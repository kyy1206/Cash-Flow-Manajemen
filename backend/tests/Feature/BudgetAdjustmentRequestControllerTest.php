<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Transaction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BudgetAdjustmentRequestControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_supervisor_can_send_a_budget_adjustment_request_without_changing_the_budget(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $category = $owner->categories()->create(['name' => 'Operasional', 'type' => 'expense']);
        $plan = $owner->monthlyPlans()->create([
            'month' => 11,
            'year' => 2026,
            'total_budget' => 1000000,
        ]);
        $plan->budgets()->create(['category_id' => $category->id, 'amount' => 250000]);
        Sanctum::actingAs($supervisor);

        $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $category->id,
            'request_type' => 'top_up',
            'requested_amount' => 50000,
            'reason' => 'Perlu penggantian komponen listrik darurat.',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.requested_amount', '50000.00');

        $this->assertDatabaseHas('budgets', [
            'monthly_plan_id' => $plan->id,
            'category_id' => $category->id,
            'amount' => 250000,
        ]);
        $this->assertDatabaseHas('monthly_plans', [
            'id' => $plan->id,
            'total_budget' => 1000000,
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $owner->id,
            'type' => 'budget_adjustment_request',
        ]);
    }

    public function test_supervisor_can_request_reallocation_between_different_expense_categories(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $source = $owner->categories()->create(['name' => 'Operasional', 'type' => 'expense']);
        $destination = $owner->categories()->create(['name' => 'Logistik', 'type' => 'expense']);
        $plan = $owner->monthlyPlans()->create([
            'month' => 11,
            'year' => 2026,
            'total_budget' => 1000000,
        ]);
        $plan->budgets()->create(['category_id' => $source->id, 'amount' => 250000]);
        Sanctum::actingAs($supervisor);

        $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $source->id,
            'destination_category_id' => $destination->id,
            'request_type' => 'reallocation',
            'requested_amount' => 50000,
            'reason' => 'Pengeluaran logistik meningkat untuk restock.',
        ])->assertCreated()
            ->assertJsonPath('data.request_type', 'reallocation')
            ->assertJsonPath('data.destination_category.name', 'Logistik');

        $this->assertDatabaseCount('budget_adjustment_requests', 1);
        $this->assertDatabaseCount('budgets', 1);
    }

    public function test_reallocation_request_cannot_exceed_unspent_source_allocation(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $source = $owner->categories()->create(['name' => 'Operasional', 'type' => 'expense']);
        $destination = $owner->categories()->create(['name' => 'Logistik', 'type' => 'expense']);
        $plan = $owner->monthlyPlans()->create([
            'month' => 11,
            'year' => 2026,
            'total_budget' => 1000000,
        ]);
        $plan->budgets()->create(['category_id' => $source->id, 'amount' => 250000]);
        $wallet = $owner->wallets()->create([
            'name' => 'Kas',
            'type' => 'cash',
            'opening_balance' => 0,
            'is_active' => true,
        ]);
        Sanctum::actingAs($supervisor);
        Transaction::create([
            'user_id' => $owner->id,
            'category_id' => $source->id,
            'wallet_id' => $wallet->id,
            'amount' => 100000,
            'date' => '2026-11-03',
            'transaction_type' => 'expense',
            'financial_status' => 'posted',
            'status' => 'completed',
            'source' => 'manual',
        ]);

        $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $source->id,
            'destination_category_id' => $destination->id,
            'request_type' => 'reallocation',
            'requested_amount' => 150001,
            'reason' => 'Perlu memindahkan pagu untuk kebutuhan operasional.',
        ])->assertUnprocessable()->assertJsonValidationErrors(['requested_amount']);

        $this->assertDatabaseCount('budget_adjustment_requests', 0);
    }

    public function test_owner_can_review_request_but_review_does_not_change_budget(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $category = $owner->categories()->create(['name' => 'Operasional', 'type' => 'expense']);
        $plan = $owner->monthlyPlans()->create([
            'month' => 11,
            'year' => 2026,
            'total_budget' => 1000000,
        ]);
        $budget = $plan->budgets()->create(['category_id' => $category->id, 'amount' => 250000]);

        Sanctum::actingAs($supervisor);
        $request = $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $category->id,
            'request_type' => 'top_up',
            'requested_amount' => 50000,
            'reason' => 'Perlu penggantian komponen listrik darurat.',
        ])->assertCreated()->json('data');

        Sanctum::actingAs($owner);
        $this->getJson("/api/budget-adjustment-requests?monthly_plan_id={$plan->id}")
            ->assertOk()
            ->assertJsonPath('data.0.requester.name', $supervisor->name);
        $this->postJson("/api/budget-adjustment-requests/{$request['id']}/reviewed")
            ->assertOk()
            ->assertJsonPath('data.status', 'reviewed');

        $this->assertDatabaseHas('budgets', ['id' => $budget->id, 'amount' => 250000]);
        $this->assertDatabaseHas('monthly_plans', ['id' => $plan->id, 'total_budget' => 1000000]);
        $this->assertDatabaseMissing('notifications', [
            'user_id' => $owner->id,
            'notification_key' => 'budget-adjustment-request:'.$request['id'],
            'read_at' => null,
        ]);
    }

    public function test_staff_cannot_create_or_review_budget_adjustment_requests(): void
    {
        $owner = User::factory()->create();
        $supervisor = User::factory()->create(['role' => 'supervisor']);
        $staff = User::factory()->create(['role' => 'staff']);
        $category = $owner->categories()->create(['name' => 'Operasional', 'type' => 'expense']);
        $plan = $owner->monthlyPlans()->create([
            'month' => 11,
            'year' => 2026,
            'total_budget' => 1000000,
        ]);
        $plan->budgets()->create(['category_id' => $category->id, 'amount' => 250000]);
        Sanctum::actingAs($supervisor);
        $adjustment = $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $category->id,
            'request_type' => 'top_up',
            'requested_amount' => 50000,
            'reason' => 'Perlu penggantian komponen listrik darurat.',
        ])->assertCreated()->json('data');
        Sanctum::actingAs($staff);

        $this->postJson('/api/budget-adjustment-requests', [
            'monthly_plan_id' => $plan->id,
            'target_category_id' => $category->id,
            'request_type' => 'top_up',
            'requested_amount' => 50000,
            'reason' => 'Perlu penggantian komponen listrik darurat.',
        ])->assertForbidden();
        $this->postJson("/api/budget-adjustment-requests/{$adjustment['id']}/reviewed")->assertForbidden();
    }
}
