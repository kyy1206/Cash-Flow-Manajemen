<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Debt;
use App\Models\DebtApprovalRequest;
use App\Models\Notification;
use App\Models\Transaction;
use App\Models\Wallet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DebtApprovalRequestController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', 'in:all,pending,approved,rejected'],
        ]);
        $query = DebtApprovalRequest::query()
            ->with(['debt:id,type,counterparty,remaining_amount,status', 'requester:id,name', 'decider:id,name', 'wallet:id,name'])
            ->when(
                isset($validated['status']) && $validated['status'] !== 'all',
                fn ($builder) => $builder->where('status', $validated['status']),
            )
            ->latest('id');
        $summary = [
            'pending_count' => (clone $query)->where('status', 'pending')->count(),
            'approved_count' => (clone $query)->where('status', 'approved')->count(),
            'rejected_count' => (clone $query)->where('status', 'rejected')->count(),
        ];
        $requests = $query->paginate(30);

        return response()->json([
            'data' => $requests,
            'summary' => $summary,
        ]);
    }

    public function approve(Request $request, DebtApprovalRequest $debtApprovalRequest): JsonResponse
    {
        $validated = $request->validate([
            'decision_note' => ['nullable', 'string', 'max:2000'],
        ]);

        $approval = DB::transaction(function () use ($request, $debtApprovalRequest, $validated): DebtApprovalRequest {
            $approval = DebtApprovalRequest::query()
                ->lockForUpdate()
                ->findOrFail($debtApprovalRequest->id);
            abort_unless($approval->status === 'pending', 409, 'Permintaan ini sudah ditindaklanjuti.');

            if ($approval->request_type === 'create_debt') {
                $debt = Debt::query()->create([
                    'created_by' => $approval->requested_by,
                    'type' => $approval->type,
                    'counterparty' => $approval->counterparty,
                    'description' => $approval->description,
                    'original_amount' => $approval->original_amount,
                    'remaining_amount' => $approval->original_amount,
                    'due_date' => $approval->due_date,
                    'status' => 'open',
                ]);
                $approval->debt_id = $debt->id;
            } else {
                $debt = Debt::query()->lockForUpdate()->findOrFail($approval->debt_id);
                abort_unless($debt->status === 'open', 409, 'Utang/piutang ini sudah lunas.');
                abort_if((float) $approval->amount > (float) $debt->remaining_amount, 422, 'Nominal melebihi sisa utang/piutang.');
                abort_unless(
                    Wallet::query()->whereKey($approval->wallet_id)->where('is_active', true)->exists(),
                    422,
                    'Sumber dana tidak aktif. Supervisor harus mengajukan ulang dengan sumber dana aktif.',
                );
            }

            $approval->update([
                'status' => 'approved',
                'decision_note' => $validated['decision_note'] ?? null,
                'decided_by' => $request->user()->id,
            ]);

            return $approval;
        });

        $this->notifyRequester($approval, 'Permintaan utang/piutang disetujui Owner.');
        $this->audit($request, $approval, 'debt.approval_approved', 'Permintaan utang/piutang disetujui Owner');

        return response()->json([
            'message' => 'Permintaan disetujui.',
            'data' => $approval->fresh()->load(['debt', 'requester:id,name', 'decider:id,name', 'wallet:id,name']),
        ]);
    }

    public function reject(Request $request, DebtApprovalRequest $debtApprovalRequest): JsonResponse
    {
        $validated = $request->validate([
            'decision_note' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $approval = DB::transaction(function () use ($request, $debtApprovalRequest, $validated): DebtApprovalRequest {
            $approval = DebtApprovalRequest::query()
                ->lockForUpdate()
                ->findOrFail($debtApprovalRequest->id);
            abort_unless($approval->status === 'pending', 409, 'Permintaan ini sudah ditindaklanjuti.');
            $approval->update([
                'status' => 'rejected',
                'decision_note' => trim($validated['decision_note']),
                'decided_by' => $request->user()->id,
            ]);

            return $approval;
        });

        $this->notifyRequester($approval, 'Permintaan utang/piutang ditolak Owner: '.$approval->decision_note);
        $this->audit($request, $approval, 'debt.approval_rejected', 'Permintaan utang/piutang ditolak Owner');

        return response()->json([
            'message' => 'Permintaan ditolak.',
            'data' => $approval->fresh()->load(['debt', 'requester:id,name', 'decider:id,name', 'wallet:id,name']),
        ]);
    }

    public function record(Request $request, DebtApprovalRequest $debtApprovalRequest): JsonResponse
    {
        abort_unless($debtApprovalRequest->request_type === 'settlement', 409, 'Hanya permintaan pembayaran yang dapat dicatat.');

        $transaction = DB::transaction(function () use ($request, $debtApprovalRequest): Transaction {
            $approval = DebtApprovalRequest::query()
                ->lockForUpdate()
                ->findOrFail($debtApprovalRequest->id);
            abort_unless($approval->status === 'approved' && $approval->recorded_at === null, 409, 'Permintaan belum disetujui atau sudah dicatat.');

            $debt = Debt::query()->lockForUpdate()->findOrFail($approval->debt_id);
            abort_unless($debt->status === 'open', 409, 'Utang/piutang ini sudah lunas.');
            abort_if((float) $approval->amount > (float) $debt->remaining_amount, 422, 'Nominal melebihi sisa utang/piutang.');
            $wallet = Wallet::query()->whereKey($approval->wallet_id)->where('is_active', true)->first();
            abort_if($wallet === null, 422, 'Sumber dana tidak aktif.');

            $remaining = round((float) $debt->remaining_amount - (float) $approval->amount, 2);
            $debt->update([
                'remaining_amount' => $remaining,
                'status' => $remaining === 0.0 ? 'settled' : 'open',
            ]);
            $transaction = Transaction::query()->create([
                'user_id' => $request->user()->id,
                'wallet_id' => $wallet->id,
                'amount' => $approval->amount,
                'description' => $approval->description
                    ?: ($debt->type === 'receivable'
                        ? 'Penerimaan piutang dari '.$debt->counterparty
                        : 'Pembayaran utang kepada '.$debt->counterparty),
                'date' => $approval->payment_date,
                'transaction_type' => $debt->type === 'receivable' ? 'income' : 'expense',
                'financial_status' => 'posted',
                'status' => 'completed',
                'source' => 'manual',
            ]);
            $approval->update(['recorded_at' => now()]);

            return $transaction;
        });

        $this->audit($request, $debtApprovalRequest, 'debt.settlement_recorded', 'Pembayaran utang/piutang disetujui Owner dan dicatat');

        return response()->json([
            'message' => 'Pembayaran/penerimaan berhasil dicatat dan saldo diperbarui.',
            'data' => $transaction,
        ], 201);
    }

    private function notifyRequester(DebtApprovalRequest $approval, string $message): void
    {
        Notification::query()->create([
            'user_id' => $approval->requested_by,
            'notification_key' => 'debt-approval-decision:'.$approval->id,
            'type' => 'debt_approval_decided',
            'message' => $message,
        ]);
    }

    private function audit(Request $request, DebtApprovalRequest $approval, string $action, string $description): void
    {
        AuditLog::query()->create([
            'user_id' => $request->user()->id,
            'action' => $action,
            'auditable_type' => DebtApprovalRequest::class,
            'auditable_id' => $approval->id,
            'description' => $description,
            'new_values' => [
                'request_type' => $approval->request_type,
                'status' => $approval->status,
                'debt_id' => $approval->debt_id,
                'amount' => $approval->amount,
                'decision_note' => $approval->decision_note,
            ],
            'ip_address' => $request->ip(),
        ]);
    }
}
