<?php

namespace Tests\Feature;

use App\Models\Debt;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DebtSupervisorWorkflowTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_supervisor_can_monitor_but_cannot_create_or_settle_debts(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $debt = Debt::create([
            'created_by' => $owner->id,
            'type' => 'payable',
            'counterparty' => 'Supplier Bahan',
            'original_amount' => 100000,
            'remaining_amount' => 100000,
            'status' => 'open',
        ]);
        $wallet = Wallet::create([
            'created_by' => $owner->id,
            'name' => 'Kas',
            'type' => 'cash',
            'opening_balance' => 500000,
        ]);
        Sanctum::actingAs($supervisor);

        $this->getJson('/api/debts')
            ->assertOk()
            ->assertJsonPath('data.data.0.counterparty', 'Supplier Bahan');
        $this->postJson('/api/debts', [
            'type' => 'payable',
            'counterparty' => 'Supplier Baru',
            'amount' => 25000,
        ])->assertForbidden();
        $this->postJson("/api/debts/{$debt->id}/settle", [
            'wallet_id' => $wallet->id,
            'amount' => 50000,
            'date' => now()->toDateString(),
        ])->assertForbidden();

        $this->assertDatabaseHas('debts', ['id' => $debt->id, 'remaining_amount' => 100000]);
        $this->assertDatabaseCount('transactions', 0);
    }

    public function test_supplier_debt_requires_supervisor_verification_before_owner_escalation(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $debt = Debt::create([
            'created_by' => $owner->id,
            'type' => 'payable',
            'counterparty' => 'Supplier Biji Kopi',
            'description' => 'Pembelian bahan baku',
            'original_amount' => 2800000,
            'remaining_amount' => 2800000,
            'status' => 'open',
        ]);
        Sanctum::actingAs($supervisor);

        $this->postJson("/api/debts/{$debt->id}/escalate", [
            'note' => 'Mohon ditinjau sebelum pembayaran supplier.',
        ])->assertUnprocessable();

        $this->postJson("/api/debts/{$debt->id}/supervisor-actions", [
            'action' => 'verification',
            'note' => 'Keterangan barang dan nominal faktur sudah diperiksa.',
        ])->assertCreated()
            ->assertJsonPath('data.action', 'verification');

        $this->postJson("/api/debts/{$debt->id}/escalate", [
            'note' => 'Mohon ditinjau sebelum pembayaran supplier.',
        ])->assertCreated()
            ->assertJsonPath('data.action', 'escalation');
        $this->postJson("/api/debts/{$debt->id}/escalate", [
            'note' => 'Mohon ditinjau kembali sebelum pembayaran supplier.',
        ])->assertConflict();

        $this->assertDatabaseCount('debt_supervisor_actions', 2);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $owner->id,
            'type' => 'debt_escalation',
        ]);
        $this->assertDatabaseHas('debts', ['id' => $debt->id, 'remaining_amount' => 2800000]);

        Sanctum::actingAs($owner);
        $this->getJson('/api/notifications?category=debt')
            ->assertOk()
            ->assertJsonPath('summary.debt_count', 1)
            ->assertJsonPath('data.data.0.type', 'debt_escalation');
        $this->getJson('/api/debts')
            ->assertOk()
            ->assertJsonCount(2, 'data.data.0.supervisor_actions');
    }

    public function test_supervisor_follow_up_notes_are_only_for_receivables(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $staff = User::factory()->create(['role' => 'staff', 'business_id' => $owner->business_id]);
        $receivable = Debt::create([
            'created_by' => $staff->id,
            'type' => 'receivable',
            'counterparty' => 'Pelanggan Katering',
            'original_amount' => 1200000,
            'remaining_amount' => 1200000,
            'status' => 'open',
        ]);
        Sanctum::actingAs($supervisor);

        $this->postJson("/api/debts/{$receivable->id}/supervisor-actions", [
            'action' => 'verification',
            'note' => 'Catatan ini tidak sesuai jenis utang.',
        ])->assertUnprocessable()->assertJsonValidationErrors('action');
        $this->postJson("/api/debts/{$receivable->id}/supervisor-actions", [
            'action' => 'follow_up',
            'note' => 'Minta PIC Staff menghubungi pelanggan hari ini.',
        ])->assertCreated()
            ->assertJsonPath('data.action', 'follow_up');
        $this->assertDatabaseHas('notifications', [
            'user_id' => $staff->id,
            'type' => 'debt_follow_up',
        ]);
    }

    public function test_staff_cannot_write_supervisor_debt_actions_or_escalate(): void
    {
        $owner = User::factory()->create();
        $staff = User::factory()->create(['role' => 'staff']);
        $debt = Debt::create([
            'created_by' => $owner->id,
            'type' => 'payable',
            'counterparty' => 'Supplier Bahan',
            'original_amount' => 100000,
            'remaining_amount' => 100000,
            'status' => 'open',
        ]);
        Sanctum::actingAs($staff);

        $this->postJson("/api/debts/{$debt->id}/supervisor-actions", [
            'action' => 'verification',
            'note' => 'Pemeriksaan faktur sudah dilakukan.',
        ])->assertForbidden();
        $this->postJson("/api/debts/{$debt->id}/escalate", [
            'note' => 'Mohon pembayaran diproses oleh Owner.',
        ])->assertForbidden();
    }

    public function test_staff_can_record_own_receivable_but_cannot_pay_supplier_debt(): void
    {
        $owner = User::factory()->create();
        $staff = User::factory()->create(['role' => 'staff', 'business_id' => $owner->business_id]);
        $wallet = Wallet::create([
            'created_by' => $owner->id,
            'name' => 'Kas',
            'type' => 'cash',
            'opening_balance' => 100000,
        ]);
        $payable = Debt::create([
            'created_by' => $staff->id,
            'type' => 'payable',
            'counterparty' => 'Supplier Bahan',
            'original_amount' => 20000,
            'remaining_amount' => 20000,
            'status' => 'open',
        ]);
        $receivable = Debt::create([
            'created_by' => $staff->id,
            'type' => 'receivable',
            'counterparty' => 'Pelanggan',
            'original_amount' => 30000,
            'remaining_amount' => 30000,
            'status' => 'open',
        ]);
        Sanctum::actingAs($staff);

        $this->postJson("/api/debts/{$payable->id}/settle", [
            'wallet_id' => $wallet->id,
            'amount' => 20000,
            'date' => now()->toDateString(),
        ])->assertForbidden();
        $this->postJson("/api/debts/{$receivable->id}/settle", [
            'wallet_id' => $wallet->id,
            'amount' => 10000,
            'date' => now()->toDateString(),
        ])->assertCreated()
            ->assertJsonPath('data.transaction_type', 'income');
    }
}
