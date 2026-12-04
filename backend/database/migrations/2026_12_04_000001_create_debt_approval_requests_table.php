<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('debt_approval_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('request_type', 20);
            $table->foreignId('debt_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('requested_by')->constrained('users')->restrictOnDelete();
            $table->string('type', 20)->nullable();
            $table->string('counterparty')->nullable();
            $table->string('description', 2000)->nullable();
            $table->decimal('original_amount', 15, 2)->nullable();
            $table->decimal('amount', 15, 2);
            $table->date('due_date')->nullable();
            $table->foreignId('wallet_id')->nullable()->constrained()->restrictOnDelete();
            $table->date('payment_date')->nullable();
            $table->string('status', 20)->default('pending');
            $table->text('decision_note')->nullable();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('recorded_at')->nullable();
            $table->timestamps();

            $table->index(['request_type', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('debt_approval_requests');
    }
};
