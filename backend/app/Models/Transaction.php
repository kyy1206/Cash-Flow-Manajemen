<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Transaction extends Model
{
    use BelongsToBusiness;

    protected $fillable = [
        'user_id',
        'budget_id',
        'amount',
        'description',
        'date',
        'merchant',
        'payment_method',
        'source',
        'status',
        'transaction_type',
        'financial_status',
        'review_status',
        'review_note',
        'reviewed_by',
        'reviewed_at',
        'category_id',
        'wallet_id',
        'destination_wallet_id',
        'expense_request_id',
        'reversal_of_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'date' => 'date',
        'reviewed_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function budget(): BelongsTo
    {
        return $this->belongsTo(Budget::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function wallet(): BelongsTo
    {
        return $this->belongsTo(Wallet::class);
    }

    public function destinationWallet(): BelongsTo
    {
        return $this->belongsTo(Wallet::class, 'destination_wallet_id');
    }

    public function reversal(): HasOne
    {
        return $this->hasOne(self::class, 'reversal_of_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function evidences(): HasMany
    {
        return $this->hasMany(TransactionEvidence::class);
    }
}
