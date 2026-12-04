<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DebtApprovalRequest extends Model
{
    use BelongsToBusiness;

    protected $fillable = [
        'request_type',
        'debt_id',
        'requested_by',
        'type',
        'counterparty',
        'description',
        'original_amount',
        'amount',
        'due_date',
        'wallet_id',
        'payment_date',
        'status',
        'decision_note',
        'decided_by',
        'recorded_at',
    ];

    protected function casts(): array
    {
        return [
            'original_amount' => 'decimal:2',
            'amount' => 'decimal:2',
            'due_date' => 'date',
            'payment_date' => 'date',
            'recorded_at' => 'datetime',
        ];
    }

    public function debt(): BelongsTo
    {
        return $this->belongsTo(Debt::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function wallet(): BelongsTo
    {
        return $this->belongsTo(Wallet::class);
    }
}
