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

    public function test_debt_creation_and_settlement_require_owner_approval_before_posting(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $wallet = Wallet::create([
            'created_by' => $owner->id,
            'name' => 'Kas',
            'type' => 'cash',
            'opening_balance' => 500000,
        ]);
        Sanctum::actingAs($supervisor);

        $this->getJson('/api/debts')
            ->assertOk()
            ->assertJsonCount(0, 'data.data');
        $this->postJson('/api/debts', [
            'type' => 'payable',
            'counterparty' => 'Supplier Bahan',
            'amount' => 25000,
            'due_date' => now()->addDays(7)->toDateString(),
        ])->assertCreated()
            ->assertJsonPath('data.request_type', 'create_debt')
            ->assertJsonPath('data.status', 'pending');
        $this->assertDatabaseCount('debts', 0);

        Sanctum::actingAs($owner);
        $approvalId = (int) $this->getJson('/api/debt-approval-requests?status=pending')
            ->assertOk()
            ->assertJsonPath('data.data.0.counterparty', 'Supplier Bahan')
            ->json('data.data.0.id');
        $this->postJson("/api/debt-approval-requests/{$approvalId}/approve", [])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $debt = Debt::query()->firstOrFail();
        $this->assertSame(25000.0, (float) $debt->remaining_amount);

        Sanctum::actingAs($supervisor);
        $this->postJson("/api/debts/{$debt->id}/settlement-requests", [
            'wallet_id' => $wallet->id,
            'amount' => 10000,
            'date' => now()->toDateString(),
        ])->assertCreated()
            ->assertJsonPath('data.request_type', 'settlement')
            ->assertJsonPath('data.status', 'pending');
        $this->assertDatabaseHas('debts', ['id' => $debt->id, 'remaining_amount' => 25000]);
        $this->assertDatabaseCount('transactions', 0);

        Sanctum::actingAs($owner);
        $settlementId = (int) $this->getJson('/api/debt-approval-requests?status=pending')
            ->assertOk()
            ->json('data.data.0.id');
        $this->postJson("/api/debt-approval-requests/{$settlementId}/approve", [])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $this->assertDatabaseHas('debts', ['id' => $debt->id, 'remaining_amount' => 25000]);

        Sanctum::actingAs($supervisor);
        $this->postJson("/api/debt-approval-requests/{$settlementId}/record")
            ->assertCreated()
            ->assertJsonPath('data.transaction_type', 'expense');
        $this->postJson("/api/debt-approval-requests/{$settlementId}/record")
            ->assertConflict();
        $this->assertDatabaseHas('debts', ['id' => $debt->id, 'remaining_amount' => 15000]);
        $this->assertDatabaseCount('transactions', 1);
        $this->assertDatabaseHas('wallets', ['id' => $wallet->id]);
    }

    public function test_staff_and_owner_cannot_use_supervisor_write_operations(): void
    {
        $owner = User::factory()->create();
        $staff = User::factory()->create(['role' => 'staff']);
        Sanctum::actingAs($staff);

        $this->getJson('/api/debts')->assertForbidden();
        $this->getJson('/api/debt-approval-requests')->assertForbidden();
        $this->postJson('/api/debts', [
            'type' => 'payable',
            'counterparty' => 'Supplier Terlarang',
            'amount' => 25000,
        ])->assertForbidden();

        Sanctum::actingAs($owner);
        $this->postJson('/api/debts', [
            'type' => 'payable',
            'counterparty' => 'Supplier Baru',
            'amount' => 25000,
        ])->assertForbidden();
        $this->assertDatabaseCount('debts', 0);
        $this->assertDatabaseCount('debt_approval_requests', 0);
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
            'user_id' => $owner->id,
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

    public function test_staff_cannot_read_or_settle_historical_debts(): void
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

        $this->getJson('/api/debts')->assertForbidden();
        $this->postJson("/api/debts/{$payable->id}/settle", [
            'wallet_id' => $wallet->id,
            'amount' => 20000,
            'date' => now()->toDateString(),
        ])->assertNotFound();
        $this->postJson("/api/debts/{$receivable->id}/settle", [
            'wallet_id' => $wallet->id,
            'amount' => 10000,
            'date' => now()->toDateString(),
        ])->assertNotFound();
        $this->assertDatabaseHas('debts', ['id' => $receivable->id, 'remaining_amount' => 30000]);
        $this->assertDatabaseCount('transactions', 0);
    }
}
