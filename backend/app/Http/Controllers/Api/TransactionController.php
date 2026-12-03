<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Budget;
use App\Models\Category;
use App\Models\Notification;
use App\Models\Transaction;
use App\Models\Wallet;
use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TransactionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['sometimes', 'date_format:Y-m-d'],
            'date_to' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'transaction_type' => ['sometimes', 'in:income,expense,transfer'],
            'financial_status' => ['sometimes', 'in:posted'],
            'category_id' => ['sometimes', 'integer'],
            'wallet_id' => ['sometimes', 'integer'],
            'search' => ['sometimes', 'string', 'max:255'],
            'attention' => ['sometimes', 'boolean'],
            'review_status' => ['sometimes', 'in:pending_review,needs_revision,validated,supervisor_recorded,not_required'],
        ]);

        $baseQuery = Transaction::query()
            ->withCount('evidences')
            ->with(['user:id,name,role', 'category:id,name,type', 'wallet:id,name', 'destinationWallet:id,name', 'reversal:id,reversal_of_id', 'reviewer:id,name'])
            ->when(
                $request->user()->isRole('owner'),
                fn (Builder $query) => $query->where(function (Builder $query): void {
                    $query->where('financial_status', 'posted')
                        ->orWhere(function (Builder $query): void {
                            $query->where('financial_status', 'draft')
                                ->whereIn('review_status', ['pending_review', 'needs_revision'])
                                ->whereHas('user', fn (Builder $userQuery) => $userQuery->where('role', 'supervisor'));
                        });
                }),
            )
            ->when(
                $request->user()->isRole('supervisor'),
                fn (Builder $query) => $query->where(function (Builder $query): void {
                    $query->where('financial_status', 'posted')
                        ->orWhere(function (Builder $query): void {
                            $query->where('financial_status', 'draft')
                                ->whereIn('review_status', ['pending_review', 'needs_revision']);
                        });
                }),
            )
            ->when(
                $request->user()->isRole('staff'),
                fn (Builder $query) => $query->where('user_id', $request->user()->id)
                    ->where(function (Builder $query): void {
                        $query->where('financial_status', 'posted')
                            ->orWhere(function (Builder $query): void {
                                $query->where('financial_status', 'draft')
                                    ->whereIn('review_status', ['pending_review', 'needs_revision']);
                            });
                    }),
            )
            ->when(isset($validated['date_from']), fn (Builder $query) => $query->whereDate('date', '>=', $validated['date_from']))
            ->when(isset($validated['date_to']), fn (Builder $query) => $query->whereDate('date', '<=', $validated['date_to']))
            ->when(isset($validated['category_id']), fn (Builder $query) => $query->where('category_id', $validated['category_id']))
            ->when(isset($validated['wallet_id']), fn (Builder $query) => $query->where(function (Builder $query) use ($validated): void {
                $query->where('wallet_id', $validated['wallet_id'])
                    ->orWhere('destination_wallet_id', $validated['wallet_id']);
            }))
            ->when(isset($validated['search']), fn (Builder $query) => $query->where(function (Builder $query) use ($validated): void {
                $search = trim($validated['search']);
                $query->where('description', 'like', '%'.$search.'%')
                    ->orWhere('merchant', 'like', '%'.$search.'%')
                    ->orWhereHas('user', fn (Builder $userQuery) => $userQuery->where('name', 'like', '%'.$search.'%'))
                    ->orWhereHas('category', fn (Builder $categoryQuery) => $categoryQuery->where('name', 'like', '%'.$search.'%'))
                    ->orWhereHas('wallet', fn (Builder $walletQuery) => $walletQuery->where('name', 'like', '%'.$search.'%'))
                    ->orWhereHas('destinationWallet', fn (Builder $walletQuery) => $walletQuery->where('name', 'like', '%'.$search.'%'));

                if (preg_match('/^(?:#?TRX-)?(\d+)$/i', $search, $matches) === 1) {
                    $query->orWhereKey((int) $matches[1]);
                }
            }));

        $reviewQuery = clone $baseQuery;
        $pendingReviewQuery = (clone $reviewQuery)->where('review_status', 'pending_review');
        $revisionQuery = (clone $reviewQuery)->where('review_status', 'needs_revision');
        if ($request->user()->isRole('owner')) {
            $pendingReviewQuery->whereHas('user', fn (Builder $query) => $query->where('role', 'supervisor'));
            $revisionQuery->whereHas('user', fn (Builder $query) => $query->where('role', 'supervisor'));
        } elseif ($request->user()->isRole('supervisor')) {
            $pendingReviewQuery->whereHas('user', fn (Builder $query) => $query->where('role', 'staff'));
            $revisionQuery->whereHas('user', fn (Builder $query) => $query->where('role', 'staff'));
        }
        $summaryQuery = (clone $baseQuery)->where('financial_status', 'posted');
        $summary = [
            'total_count' => (clone $summaryQuery)->count(),
            'income_count' => (clone $summaryQuery)->where('transaction_type', 'income')->count(),
            'expense_count' => (clone $summaryQuery)->where('transaction_type', 'expense')->count(),
            'transfer_count' => (clone $summaryQuery)->where('transaction_type', 'transfer')->count(),
            'income_total' => (float) (clone $summaryQuery)->where('transaction_type', 'income')->sum('amount'),
            'expense_total' => (float) (clone $summaryQuery)->where('transaction_type', 'expense')->sum('amount'),
            'transfer_total' => (float) (clone $summaryQuery)->where('transaction_type', 'transfer')->sum('amount'),
            'attention_count' => (clone $summaryQuery)->where(function (Builder $query): void {
                $query->whereNotNull('reversal_of_id')->orWhereHas('reversal');
            })->count(),
            'pending_review_count' => $pendingReviewQuery->count(),
            'needs_revision_count' => $revisionQuery->count(),
            'validated_count' => (clone $reviewQuery)->where('review_status', 'validated')->count(),
        ];

        $transactionsQuery = clone $baseQuery;
        $transactions = $transactionsQuery
            ->when(isset($validated['review_status']), function (Builder $query) use ($validated, $request): void {
                $query->where('review_status', $validated['review_status']);
                if ($validated['review_status'] === 'pending_review' || $validated['review_status'] === 'needs_revision') {
                    if ($request->user()->isRole('owner')) {
                        $query->whereHas('user', fn (Builder $userQuery) => $userQuery->where('role', 'supervisor'));
                    } elseif ($request->user()->isRole('supervisor')) {
                        $query->whereHas('user', fn (Builder $userQuery) => $userQuery->where('role', 'staff'));
                    }
                }
            })
            ->when(isset($validated['transaction_type']), fn (Builder $query) => $query->where('transaction_type', $validated['transaction_type']))
            ->when(isset($validated['financial_status']), fn (Builder $query) => $query->where('financial_status', $validated['financial_status']))
            ->when(($validated['attention'] ?? false), fn (Builder $query) => $query->where(function (Builder $query): void {
                $query->whereNotNull('reversal_of_id')->orWhereHas('reversal');
            }))
            ->when(
                $request->user()->isRole('owner'),
                fn (Builder $query) => $query->orderByRaw("CASE WHEN financial_status = 'draft' THEN 0 ELSE 1 END"),
            )
            ->orderByDesc('date')
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json(['data' => $transactions, 'summary' => $summary]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'transaction_type' => ['required', 'in:income,expense,transfer'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'wallet_id' => ['required', 'integer', 'exists:wallets,id'],
            'destination_wallet_id' => ['nullable', 'integer', 'different:wallet_id', 'exists:wallets,id'],
            'budget_id' => ['nullable', 'integer', 'exists:budgets,id'],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:9999999999999.99'],
            'description' => ['nullable', 'string', 'max:2000'],
            'date' => ['required', 'date_format:Y-m-d'],
            'merchant' => ['nullable', 'string', 'max:255'],
            'payment_method' => ['nullable', 'string', 'max:100'],
            'source' => ['sometimes', 'in:manual,ocr'],
            'evidence' => [$request->user()->isRole('owner') ? 'nullable' : 'required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:10240'],
        ]);

        abort_if(
            $request->user()->isRole('owner') && $validated['transaction_type'] !== 'transfer',
            403,
            'Owner hanya dapat memantau dan mengoreksi transaksi pemasukan dan pengeluaran.',
        );

        $wallet = Wallet::query()->whereKey($validated['wallet_id'])->where('is_active', true)->first();
        if ($wallet === null) {
            throw ValidationException::withMessages(['wallet_id' => ['Sumber dana tidak aktif atau tidak ditemukan.']]);
        }

        $destinationWallet = null;
        $requiresOwnerReview = false;
        if (isset($validated['budget_id'])) {
            $ownerId = (int) ($request->user()->business?->owner_user_id ?? $request->user()->id);
            $budget = Budget::query()
                ->whereKey($validated['budget_id'])
                ->whereHas('monthlyPlan', fn (Builder $query) => $query->where('user_id', $ownerId))
                ->with('monthlyPlan')
                ->first();

            if ($budget === null) {
                throw ValidationException::withMessages(['budget_id' => ['Anggaran usaha tidak ditemukan.']]);
            }

            if ($budget->monthlyPlan->year !== (int) substr($validated['date'], 0, 4)
                || $budget->monthlyPlan->month !== (int) substr($validated['date'], 5, 2)) {
                throw ValidationException::withMessages(['date' => ['Tanggal transaksi harus berada pada periode anggaran yang dipilih.']]);
            }

            if (isset($validated['category_id']) && $validated['category_id'] !== $budget->category_id) {
                throw ValidationException::withMessages(['category_id' => ['Kategori harus sesuai dengan anggaran yang dipilih.']]);
            }

            $validated['category_id'] ??= $budget->category_id;
        }

        if ($validated['transaction_type'] === 'transfer') {
            if (! $request->user()->isRole('owner')) {
                abort(403, 'Transfer antar rekening hanya dapat dicatat oleh Owner.');
            }

            if (empty($validated['destination_wallet_id'])) {
                throw ValidationException::withMessages(['destination_wallet_id' => ['Tujuan transfer wajib dipilih.']]);
            }

            $destinationWallet = Wallet::query()->whereKey($validated['destination_wallet_id'])
                ->where('is_active', true)->first();
            if ($destinationWallet === null) {
                throw ValidationException::withMessages(['destination_wallet_id' => ['Sumber dana tujuan tidak aktif.']]);
            }

            if (isset($validated['category_id'])) {
                throw ValidationException::withMessages(['category_id' => ['Transfer internal tidak menggunakan kategori pemasukan atau pengeluaran.']]);
            }
        }

        if ($validated['transaction_type'] !== 'transfer') {
            if (empty($validated['category_id'])) {
                throw ValidationException::withMessages(['category_id' => ['Kategori wajib dipilih.']]);
            }

            $category = Category::query()->whereKey($validated['category_id'])
                ->where('type', $validated['transaction_type'])->first();
            if ($category === null) {
                throw ValidationException::withMessages(['category_id' => ['Kategori tidak sesuai dengan jenis transaksi.']]);
            }

            if ($validated['transaction_type'] === 'expense'
                && $this->requiresApproval(
                    $category,
                    (float) $validated['amount'],
                    $request->user()->business?->approval_threshold,
                )) {
                if ($request->user()->isRole('staff')) {
                    throw ValidationException::withMessages([
                        'amount' => ['Pengeluaran ini harus diajukan kepada Supervisor sebelum dibayarkan.'],
                    ]);
                }

                $requiresOwnerReview = $request->user()->isRole('supervisor');
            }
        }

        $evidence = $validated['evidence'] ?? null;
        $transaction = DB::transaction(function () use ($request, $validated, $wallet, $destinationWallet, $evidence, $requiresOwnerReview): Transaction {
            $transaction = Transaction::create([
                'user_id' => $request->user()->id,
                'category_id' => $validated['category_id'] ?? null,
                'budget_id' => $validated['budget_id'] ?? null,
                'wallet_id' => $wallet->id,
                'destination_wallet_id' => $destinationWallet?->id,
                'amount' => $validated['amount'],
                'description' => $validated['description'] ?? null,
                'date' => $validated['date'],
                'merchant' => $validated['merchant'] ?? null,
                'payment_method' => $validated['payment_method'] ?? null,
                'source' => $validated['source'] ?? 'manual',
                'status' => 'completed',
                'transaction_type' => $validated['transaction_type'],
                'financial_status' => $request->user()->isRole('staff') || $requiresOwnerReview ? 'draft' : 'posted',
                'review_status' => match ($request->user()->role) {
                    'staff' => 'pending_review',
                    'supervisor' => $requiresOwnerReview ? 'pending_review' : 'supervisor_recorded',
                    default => 'not_required',
                },
            ]);

            if ($evidence instanceof UploadedFile) {
                $this->storeEvidence($transaction, $request, $evidence);
            }

            return $transaction;
        });

        $submittedForReview = $request->user()->isRole('staff');
        if ($requiresOwnerReview) {
            $this->notifyOwnerOfPendingTransaction($request, $transaction);
        }
        $this->audit(
            $request,
            $submittedForReview || $requiresOwnerReview ? 'transaction.submitted_for_review' : 'transaction.posted',
            $transaction,
            $submittedForReview
                ? 'Transaksi dikirim untuk diperiksa Supervisor'
                : ($requiresOwnerReview
                    ? 'Pengeluaran Supervisor dikirim untuk persetujuan Owner'
                    : 'Transaksi '.$transaction->transaction_type.' diposting'),
        );

        if (! $submittedForReview && ! $requiresOwnerReview) {
            $this->syncBudgetAlerts($request, $validated['date']);
        }

        return response()->json([
            'message' => $submittedForReview
                ? 'Transaksi dikirim ke Supervisor untuk diperiksa. Saldo belum berubah.'
                : ($requiresOwnerReview
                    ? 'Pengeluaran menunggu persetujuan Owner. Saldo belum berubah.'
                    : 'Transaksi berhasil dicatat dan saldo diperbarui.'),
            'data' => $transaction->load(['category', 'wallet', 'destinationWallet', 'user:id,name', 'reviewer:id,name'])->loadCount('evidences'),
        ], 201);
    }

    public function validateReview(Request $request, Transaction $transaction): JsonResponse
    {
        $reviewed = DB::transaction(function () use ($request, $transaction): Transaction {
            $record = Transaction::query()->lockForUpdate()->findOrFail($transaction->id);
            $this->authorizeReview($request, $record);
            abort_unless(
                $record->financial_status === 'draft' && $record->review_status === 'pending_review',
                409,
                'Transaksi ini tidak lagi menunggu pemeriksaan.',
            );

            $record->update([
                'financial_status' => 'posted',
                'review_status' => 'validated',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_note' => null,
            ]);

            return $record->fresh();
        });

        $isSupervisorTransaction = $reviewed->user()->value('role') === 'supervisor';
        $this->audit(
            $request,
            'transaction.validated',
            $reviewed,
            $isSupervisorTransaction
                ? 'Pengeluaran Supervisor disetujui Owner dan diposting'
                : 'Transaksi Staff divalidasi dan diposting',
        );
        if ($isSupervisorTransaction) {
            Notification::create([
                'user_id' => $reviewed->user_id,
                'type' => 'transaction_owner_approved',
                'message' => 'Pengeluaran Anda disetujui Owner dan saldo usaha telah diperbarui.',
            ]);
        }
        $this->syncBudgetAlerts($request, $reviewed->date->toDateString());

        return response()->json([
            'message' => 'Transaksi tervalidasi dan saldo diperbarui.',
            'data' => $reviewed->load(['category', 'wallet', 'destinationWallet', 'user:id,name', 'reviewer:id,name'])->loadCount('evidences'),
        ]);
    }

    public function requestRevision(Request $request, Transaction $transaction): JsonResponse
    {
        $validated = $request->validate([
            'note' => ['required', 'string', 'max:1000'],
        ]);

        $record = DB::transaction(function () use ($request, $transaction, $validated): Transaction {
            $record = Transaction::query()->lockForUpdate()->findOrFail($transaction->id);
            $this->authorizeReview($request, $record);
            abort_unless(
                $record->financial_status === 'draft' && $record->review_status === 'pending_review',
                409,
                'Transaksi ini tidak lagi menunggu pemeriksaan.',
            );

            $record->update([
                'review_status' => 'needs_revision',
                'review_note' => trim($validated['note']),
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ]);

            return $record->fresh();
        });

        $isSupervisorTransaction = $record->user()->value('role') === 'supervisor';
        $this->audit(
            $request,
            'transaction.revision_requested',
            $record,
            $isSupervisorTransaction
                ? 'Pengeluaran Supervisor dikembalikan oleh Owner untuk diperbaiki'
                : 'Transaksi dikembalikan kepada Staff untuk diperbaiki',
        );
        if ($isSupervisorTransaction) {
            Notification::create([
                'user_id' => $record->user_id,
                'type' => 'transaction_owner_revision',
                'message' => 'Pengeluaran Anda perlu diperbaiki: '.trim($validated['note']),
            ]);
        }

        return response()->json([
            'message' => $isSupervisorTransaction
                ? 'Permintaan perbaikan dikirim kepada Supervisor.'
                : 'Permintaan perbaikan dikirim kepada Staff.',
            'data' => $record->load(['category', 'wallet', 'destinationWallet', 'user:id,name', 'reviewer:id,name'])->loadCount('evidences'),
        ]);
    }

    public function resubmit(Request $request, Transaction $transaction): JsonResponse
    {
        $validated = $request->validate([
            'transaction_type' => ['required', 'in:income,expense'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'wallet_id' => ['required', 'integer', 'exists:wallets,id'],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:9999999999999.99'],
            'description' => ['nullable', 'string', 'max:2000'],
            'date' => ['required', 'date_format:Y-m-d'],
            'merchant' => ['nullable', 'string', 'max:255'],
            'payment_method' => ['nullable', 'string', 'max:100'],
            'source' => ['sometimes', 'in:manual,ocr'],
            'evidence' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:10240'],
        ]);

        $record = DB::transaction(function () use ($request, $transaction, $validated): Transaction {
            $record = Transaction::query()->lockForUpdate()->findOrFail($transaction->id);
            abort_unless(
                $request->user()->isRole('staff', 'supervisor')
                    && $record->user_id === $request->user()->id
                    && $record->financial_status === 'draft'
                    && $record->review_status === 'needs_revision',
                404,
            );
            $evidence = $validated['evidence'];

            $wallet = Wallet::query()->whereKey($validated['wallet_id'])->where('is_active', true)->first();
            if ($wallet === null) {
                throw ValidationException::withMessages(['wallet_id' => ['Sumber dana tidak aktif atau tidak ditemukan.']]);
            }

            $category = Category::query()->whereKey($validated['category_id'])
                ->where('type', $validated['transaction_type'])->first();
            if ($category === null) {
                throw ValidationException::withMessages(['category_id' => ['Kategori tidak sesuai dengan jenis transaksi.']]);
            }

            if ($record->budget_id !== null) {
                $budget = Budget::query()->whereKey($record->budget_id)->with('monthlyPlan')->first();
                if ($budget === null
                    || (int) substr($validated['date'], 0, 4) !== $budget->monthlyPlan->year
                    || (int) substr($validated['date'], 5, 2) !== $budget->monthlyPlan->month
                    || $budget->category_id !== (int) $validated['category_id']) {
                    throw ValidationException::withMessages([
                        'date' => ['Tanggal dan kategori harus tetap sesuai dengan anggaran transaksi.'],
                    ]);
                }
            }

            if ($request->user()->isRole('staff')
                && $validated['transaction_type'] === 'expense'
                && $this->requiresApproval(
                    $category,
                    (float) $validated['amount'],
                    $request->user()->business?->approval_threshold,
                )) {
                throw ValidationException::withMessages([
                    'amount' => ['Pengeluaran ini harus diajukan kepada Supervisor sebelum dibayarkan.'],
                ]);
            }

            unset($validated['evidence']);
            $record->update([
                ...$validated,
                'review_status' => 'pending_review',
                'review_note' => null,
                'reviewed_by' => null,
                'reviewed_at' => null,
            ]);

            $this->storeEvidence($record, $request, $evidence);

            return $record->fresh();
        });

        $this->audit($request, 'transaction.resubmitted_for_review', $record, 'Transaksi diperbaiki dan dikirim ulang untuk pemeriksaan');
        if ($request->user()->isRole('supervisor')) {
            $this->notifyOwnerOfPendingTransaction($request, $record);
        }

        return response()->json([
            'message' => $request->user()->isRole('supervisor')
                ? 'Perbaikan dikirim kembali kepada Owner. Saldo belum berubah.'
                : 'Perbaikan dikirim kembali ke Supervisor. Saldo belum berubah.',
            'data' => $record->load(['category', 'wallet', 'destinationWallet', 'user:id,name', 'reviewer:id,name'])->loadCount('evidences'),
        ]);
    }

    public function show(Request $request, Transaction $transaction): JsonResponse
    {
        abort_unless(
            $transaction->financial_status === 'posted'
                || ! $request->user()->isRole('owner')
                || (in_array($transaction->review_status, ['pending_review', 'needs_revision'], true)
                    && $transaction->user()->value('role') === 'supervisor'),
            404,
        );
        abort_unless(
            ! $request->user()->isRole('staff') || $transaction->user_id === $request->user()->id,
            404,
        );

        return response()->json([
            'data' => $transaction->load(['category', 'wallet', 'destinationWallet', 'user:id,name', 'reviewer:id,name'])->loadCount('evidences'),
        ]);
    }

    public function downloadEvidence(Request $request, Transaction $transaction): StreamedResponse
    {
        abort_unless(
            $request->user()->isRole('supervisor')
                || ($request->user()->isRole('owner')
                    && ($transaction->financial_status === 'posted'
                        || $transaction->user()->value('role') === 'supervisor'))
                || ($request->user()->isRole('staff') && $transaction->user_id === $request->user()->id),
            404,
        );

        $evidence = $transaction->evidences()->latest('id')->firstOrFail();
        abort_unless(Storage::disk('local')->exists($evidence->file_path), 404);

        return Storage::disk('local')->download($evidence->file_path, $evidence->original_name);
    }

    public function update(Request $request, Transaction $transaction): JsonResponse
    {
        abort_if($transaction->financial_status === 'posted', 409, 'Transaksi Posted tidak dapat diedit. Buat transaksi koreksi agar jejak audit tetap utuh.');

        return response()->json(['message' => 'Hanya transaksi Draft yang dapat diperbarui.'], 409);
    }

    public function destroy(Transaction $transaction): JsonResponse
    {
        abort_if($transaction->financial_status === 'posted', 409, 'Transaksi Posted tidak dapat dihapus. Gunakan mekanisme koreksi.');

        return response()->json(['message' => 'Transaksi Draft tidak tersedia untuk dihapus melalui endpoint ini.'], 409);
    }

    public function reverse(Request $request, Transaction $transaction): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $reversal = DB::transaction(function () use ($request, $transaction, $validated): Transaction {
            $original = Transaction::query()->lockForUpdate()->findOrFail($transaction->id);
            abort_unless($original->financial_status === 'posted', 409, 'Hanya transaksi Posted yang dapat dikoreksi.');
            abort_if(
                Transaction::query()->where('reversal_of_id', $original->id)->exists(),
                409,
                'Transaksi ini sudah dikoreksi.',
            );

            $isTransfer = $original->transaction_type === 'transfer';
            $type = match ($original->transaction_type) {
                'income' => 'expense',
                'expense' => 'income',
                default => 'transfer',
            };

            return Transaction::create([
                'user_id' => $request->user()->id,
                'category_id' => $isTransfer || $type !== $original->transaction_type ? null : $original->category_id,
                'wallet_id' => $isTransfer ? $original->destination_wallet_id : $original->wallet_id,
                'destination_wallet_id' => $isTransfer ? $original->wallet_id : null,
                'amount' => $original->amount,
                'description' => 'Koreksi transaksi #'.$original->id.': '.$validated['reason'],
                'date' => now()->toDateString(),
                'transaction_type' => $type,
                'financial_status' => 'posted',
                'status' => 'completed',
                'source' => 'manual',
                'reversal_of_id' => $original->id,
            ]);
        });

        $this->audit($request, 'transaction.reversed', $reversal, 'Transaksi #'.$transaction->id.' dikoreksi');

        return response()->json(['data' => $reversal], 201);
    }

    private function requiresApproval(Category $category, float $amount, ?float $threshold): bool
    {
        return $category->requires_approval || ($threshold !== null && $amount >= (float) $threshold);
    }

    private function authorizeReview(Request $request, Transaction $transaction): void
    {
        $authorRole = $transaction->user()->value('role');
        abort_unless(
            ($authorRole === 'staff' && $request->user()->isRole('supervisor'))
                || ($authorRole === 'supervisor' && $request->user()->isRole('owner')),
            403,
            'Role Anda tidak berwenang meninjau transaksi ini.',
        );
    }

    private function notifyOwnerOfPendingTransaction(Request $request, Transaction $transaction): void
    {
        $ownerId = (int) ($request->user()->business?->owner_user_id ?? $request->user()->id);
        Notification::create([
            'user_id' => $ownerId,
            'type' => 'transaction_owner_review',
            'message' => 'Pengeluaran Supervisor menunggu persetujuan Owner.',
        ]);
    }

    private function audit(Request $request, string $action, Transaction $transaction, string $description): void
    {
        AuditLog::create([
            'user_id' => $request->user()->id,
            'action' => $action,
            'auditable_type' => Transaction::class,
            'auditable_id' => $transaction->id,
            'description' => $description,
            'new_values' => $transaction->only([
                'transaction_type',
                'amount',
                'wallet_id',
                'category_id',
                'date',
                'financial_status',
                'review_status',
                'review_note',
                'reviewed_by',
            ]),
            'ip_address' => $request->ip(),
        ]);
    }

    private function syncBudgetAlerts(Request $request, string $date): void
    {
        app(NotificationService::class)->syncBudgetAlertsForBusinessDate($request->user(), $date);
    }

    private function storeEvidence(Transaction $transaction, Request $request, UploadedFile $file): void
    {
        $path = $file->store('transaction-evidence', 'local');
        abort_if($path === false, 500, 'Bukti transaksi gagal disimpan.');

        $transaction->evidences()->create([
            'uploaded_by' => $request->user()->id,
            'file_path' => $path,
            'original_name' => mb_substr(basename($file->getClientOriginalName()), 0, 255),
        ]);
    }
}
