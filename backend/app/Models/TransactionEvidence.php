<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransactionEvidence extends Model
{
    protected $table = 'transaction_evidences';

    protected $fillable = [
        'transaction_id',
        'uploaded_by',
        'file_path',
        'original_name',
    ];

    protected $hidden = [
        'file_path',
    ];

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
