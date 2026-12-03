<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BudgetAdjustmentRequest;
use App\Models\Category;
use App\Models\MonthlyPlan;
use App\Models\Notification;
use App\Models\Transaction;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class BudgetAdjustmentRequestController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'monthly_plan_id' => ['sometimes', 'integer'],
        ]);
        $user = $request->user();
        $requests = BudgetAdjustmentRequest::query()
            ->with([
                'monthlyPlan:id,month,year',
                'requester:id,name',
                'reviewer:id,name',
                'targetCategory:id,name',
                'destinationCategory:id,name',
            ])
            ->when(
                $user->isRole('owner'),
                fn ($query) => $query->whereHas(
                    'monthlyPlan',
                    fn ($planQuery) => $planQuery->where('user_id', $user->id),
                ),
                fn ($query) => $query->where('requested_by', $user->id),
            )
            ->when(
                isset($validated['monthly_plan_id']),
                fn ($query) => $query->where('monthly_plan_id', $validated['monthly_plan_id']),
            )
            ->latest()
            ->limit(30)
            ->get();

        return response()->json(['data' => $requests]);
    }

    public function store(Request $request): JsonResponse
    {
        $reason = $request->input('reason');
        if (is_string($reason)) {
            $request->merge(['reason' => trim($reason)]);
        }

        $validated = $request->validate([
            'monthly_plan_id' => ['required', 'integer'],
            'target_category_id' => ['required', 'integer'],
            'destination_category_id' => [
                Rule::requiredIf($request->input('request_type') === 'reallocation'),
                'nullable',
                'integer',
            ],
            'requested_amount' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:9999999999999.99'],
            'request_type' => ['required', Rule::in(['top_up', 'reallocation'])],
            'reason' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $user = $request->user();
        $ownerId = (int) ($user->business?->owner_user_id ?? 0);
        $plan = MonthlyPlan::query()
            ->where('user_id', $ownerId)
            ->findOrFail($validated['monthly_plan_id']);
        $targetCategory = Category::query()
            ->where('type', 'expense')
            ->findOrFail($validated['target_category_id']);

        $sourceBudget = $plan->budgets()->where('category_id', $targetCategory->id)->first();
        if ($sourceBudget === null) {
            throw ValidationException::withMessages([
                'target_category_id' => ['Pilih kategori yang telah dialokasikan pada periode ini.'],
            ]);
        }

        if ($validated['request_type'] === 'reallocation') {
            $periodStart = sprintf('%04d-%02d-01', $plan->year, $plan->month);
            $periodEnd = CarbonImmutable::create($plan->year, $plan->month, 1)->endOfMonth()->toDateString();
            $spent = (float) Transaction::query()
                ->where('category_id', $targetCategory->id)
                ->where('transaction_type', 'expense')
                ->where('financial_status', 'posted')
                ->whereBetween('date', [$periodStart, $periodEnd])
                ->sum('amount');
            $availableAmount = max(0, (float) $sourceBudget->amount - $spent);

            if ((float) $validated['requested_amount'] > $availableAmount) {
                throw ValidationException::withMessages([
                    'requested_amount' => ['Nominal relokasi tidak boleh melebihi sisa pagu pada kategori sumber.'],
                ]);
            }
        }

        $destinationCategory = null;
        if ($validated['request_type'] === 'reallocation') {
            $destinationCategory = Category::query()
                ->where('type', 'expense')
                ->findOrFail($validated['destination_category_id']);

            if ($destinationCategory->id === $targetCategory->id) {
                throw ValidationException::withMessages([
                    'destination_category_id' => ['Kategori tujuan harus berbeda dari kategori asal.'],
                ]);
            }
        } elseif (isset($validated['destination_category_id'])) {
            throw ValidationException::withMessages([
                'destination_category_id' => ['Kategori tujuan hanya berlaku untuk permintaan relokasi.'],
            ]);
        }

        $owner = User::query()->findOrFail($ownerId);
        $adjustmentRequest = DB::transaction(function () use ($validated, $user, $plan, $targetCategory, $destinationCategory, $owner): BudgetAdjustmentRequest {
            $adjustmentRequest = BudgetAdjustmentRequest::query()->create([
                'monthly_plan_id' => $plan->id,
                'requested_by' => $user->id,
                'target_category_id' => $targetCategory->id,
                'destination_category_id' => $destinationCategory?->id,
                'requested_amount' => $validated['requested_amount'],
                'request_type' => $validated['request_type'],
                'reason' => $validated['reason'],
                'status' => 'pending',
            ]);

            Notification::query()->create([
                'user_id' => $owner->id,
                'notification_key' => 'budget-adjustment-request:'.$adjustmentRequest->id,
                'type' => 'budget_adjustment_request',
                'message' => sprintf(
                    '%s mengajukan %s untuk kategori %s sebesar Rp %s.',
                    $user->name,
                    $validated['request_type'] === 'top_up' ? 'penambahan pagu' : 'relokasi pagu',
                    $targetCategory->name,
                    number_format((float) $validated['requested_amount'], 0, ',', '.'),
                ),
            ]);

            return $adjustmentRequest;
        });

        return response()->json([
            'message' => 'Permintaan penyesuaian anggaran telah dikirim kepada Owner.',
            'data' => $adjustmentRequest->load([
                'monthlyPlan:id,month,year',
                'requester:id,name',
                'targetCategory:id,name',
                'destinationCategory:id,name',
            ]),
        ], 201);
    }

    public function markReviewed(Request $request, BudgetAdjustmentRequest $budgetAdjustmentRequest): JsonResponse
    {
        $ownedRequest = BudgetAdjustmentRequest::query()
            ->whereKey($budgetAdjustmentRequest->id)
            ->whereHas('monthlyPlan', fn ($query) => $query->where('user_id', $request->user()->id))
            ->firstOrFail();

        DB::transaction(function () use ($ownedRequest, $request): void {
            if ($ownedRequest->status === 'pending') {
                $ownedRequest->update([
                    'status' => 'reviewed',
                    'reviewed_by' => $request->user()->id,
                    'reviewed_at' => now(),
                ]);
            }

            Notification::query()
                ->where('user_id', $request->user()->id)
                ->where('notification_key', 'budget-adjustment-request:'.$ownedRequest->id)
                ->whereNull('read_at')
                ->update(['read_at' => now()]);
        });

        return response()->json([
            'message' => 'Permintaan ditandai telah ditinjau. Perubahan pagu tetap dilakukan terpisah oleh Owner.',
            'data' => $ownedRequest->fresh()->load([
                'monthlyPlan:id,month,year',
                'requester:id,name',
                'reviewer:id,name',
                'targetCategory:id,name',
                'destinationCategory:id,name',
            ]),
        ]);
    }
}
