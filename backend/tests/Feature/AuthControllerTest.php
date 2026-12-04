<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Category;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_initial_owner_setup_creates_a_hashed_password_and_token(): void
    {
        $response = $this->postJson('/api/setup/owner', [
            'name' => 'Business Owner',
            'email' => 'owner@example.com',
            'business_name' => 'Toko Contoh',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
        ])->assertCreated()
            ->assertJsonPath('user.email', 'owner@example.com')
            ->assertJsonPath('user.role', 'owner')
            ->assertJsonPath('user.business.business_name', 'Toko Contoh')
            ->assertJsonMissingPath('user.password')
            ->assertJsonStructure(['token']);

        $this->postJson('/api/register', [
            'name' => 'Public User',
            'email' => 'public@example.com',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
        ])->assertNotFound();

        $user = User::where('email', 'owner@example.com')->firstOrFail();
        $this->assertTrue(Hash::check('StrongPass123!', $user->password));
        $this->assertDatabaseCount('businesses', 1);
        $this->assertDatabaseCount('wallets', 1);
        $this->assertDatabaseHas('wallets', [
            'created_by' => $user->id,
            'name' => 'Kas Tunai',
            'opening_balance' => 0,
        ]);
        $this->assertDatabaseCount('categories', 4);
        $this->assertSame(2, Category::where('type', 'income')->count());
        $this->assertSame(2, Category::where('type', 'expense')->count());

        $this->withToken($response->json('token'))->getJson('/api/profile')->assertOk()
            ->assertJsonPath('data.role', 'owner')
            ->assertJsonPath('data.business.business_name', 'Toko Contoh');
        $this->withToken($response->json('token'))->getJson('/api/users')->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_multiple_owners_can_register_independent_businesses(): void
    {
        foreach ([
            ['name' => 'Owner Satu', 'email' => 'owner-one@example.com', 'business_name' => 'Usaha Satu'],
            ['name' => 'Owner Dua', 'email' => 'owner-two@example.com', 'business_name' => 'Usaha Dua'],
        ] as $owner) {
            $this->postJson('/api/setup/owner', $owner + [
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
            ])->assertCreated();
        }

        $this->assertDatabaseCount('users', 2);
        $this->assertDatabaseCount('businesses', 2);
    }

    public function test_owners_cannot_read_each_others_wallets_or_transactions(): void
    {
        Storage::fake('local');
        $owners = [];
        foreach ([
            ['name' => 'Owner Satu', 'email' => 'owner-one@example.com', 'business_name' => 'Usaha Satu'],
            ['name' => 'Owner Dua', 'email' => 'owner-two@example.com', 'business_name' => 'Usaha Dua'],
        ] as $owner) {
            $owners[] = $this->postJson('/api/setup/owner', $owner + [
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
            ])->assertCreated()->json('user.id');
        }

        $firstOwner = User::findOrFail($owners[0]);
        $secondOwner = User::findOrFail($owners[1]);
        $firstWallet = Wallet::where('created_by', $firstOwner->id)->firstOrFail();
        $firstCategory = Category::where('user_id', $firstOwner->id)->where('type', 'income')->firstOrFail();

        $staff = User::factory()->create(['role' => 'staff']);
        $this->actingAs($staff, 'sanctum')->post('/api/transactions', [
            'transaction_type' => 'income',
            'category_id' => $firstCategory->id,
            'wallet_id' => $firstWallet->id,
            'amount' => 100000,
            'date' => now()->toDateString(),
            'evidence' => UploadedFile::fake()->image('bukti.jpg'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $transactionId = $this->getJson('/api/transactions')->json('data.data.0.id');
        $this->actingAs($secondOwner, 'sanctum');

        $this->getJson('/api/wallets')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/transactions')->assertOk()->assertJsonPath('data.total', 0);
        $this->getJson("/api/transactions/{$transactionId}")->assertNotFound();
    }

    public function test_staff_cannot_reference_another_business_wallet_or_category(): void
    {
        $owners = [];
        foreach ([
            ['name' => 'Owner Satu', 'email' => 'owner-one@example.com', 'business_name' => 'Usaha Satu'],
            ['name' => 'Owner Dua', 'email' => 'owner-two@example.com', 'business_name' => 'Usaha Dua'],
        ] as $owner) {
            $owners[] = $this->postJson('/api/setup/owner', $owner + [
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
            ])->assertCreated()->json('user.id');
        }

        $foreignWallet = Wallet::where('created_by', $owners[1])->firstOrFail();
        $foreignCategory = Category::where('user_id', $owners[1])->where('type', 'expense')->firstOrFail();
        $staff = User::factory()->create(['role' => 'staff']);
        $this->actingAs($staff, 'sanctum')->postJson('/api/expense-requests', [
            'wallet_id' => $foreignWallet->id,
            'category_id' => $foreignCategory->id,
            'amount' => 10000,
            'purpose' => 'Pengajuan lintas usaha',
        ])->assertUnprocessable();

        $this->assertDatabaseCount('expense_requests', 0);
    }

    public function test_owner_can_create_staff_and_supervisor_inside_their_business(): void
    {
        $owner = User::factory()->create(['role' => 'owner']);
        $otherOwner = User::factory()->create(['role' => 'owner']);
        $createdUsers = [];

        $this->actingAs($owner, 'sanctum');
        $this->postJson('/api/users', [
            'name' => 'Staff Lemah',
            'email' => 'staff-lemah@example.com',
            'role' => 'staff',
            'password' => 'weakpassword',
        ])->assertUnprocessable()->assertJsonValidationErrors(['password']);

        foreach (['supervisor', 'staff'] as $role) {
            $createdUsers[] = $this->postJson('/api/users', [
                'name' => ucfirst($role).' Satu',
                'email' => $role.'-satu@example.com',
                'role' => $role,
                'password' => 'StrongPass123!',
            ])->assertCreated()
                ->assertJsonPath('data.role', $role)
                ->assertJsonPath('data.business_id', $owner->business_id)
                ->json('data.id');
        }

        $this->patchJson('/api/users/'.$createdUsers[0], ['password' => 'weakpassword'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password']);

        $this->getJson('/api/users')->assertOk()->assertJsonCount(3, 'data');
        $this->actingAs($otherOwner, 'sanctum');
        $this->getJson('/api/users')->assertOk()->assertJsonCount(1, 'data');
        $this->patchJson('/api/users/'.$createdUsers[0], ['is_active' => false])->assertNotFound();
    }

    public function test_login_returns_a_token_for_valid_credentials(): void
    {
        $user = User::factory()->create(['role' => 'owner', 'password' => 'StrongPass123!']);
        $business = Business::create([
            'owner_user_id' => $user->id,
            'business_name' => 'Toko Contoh',
        ]);
        $user->update(['business_id' => $business->id]);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'StrongPass123!',
        ])->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.business.business_name', 'Toko Contoh')
            ->assertJsonStructure(['token']);
    }

    public function test_owner_setup_rejects_passwords_missing_any_complexity_requirement(): void
    {
        foreach ([
            'short',
            'lowercase123!',
            'UPPERCASE123!',
            'NoNumbers!!',
            'NoSymbol123',
        ] as $index => $password) {
            $this->postJson('/api/setup/owner', [
                'name' => 'Business Owner',
                'email' => "owner-{$index}@example.com",
                'business_name' => 'Toko Contoh',
                'password' => $password,
                'password_confirmation' => $password,
            ])->assertUnprocessable()->assertJsonValidationErrors(['password']);
        }

        $this->assertDatabaseCount('users', 0);
    }

    public function test_existing_password_without_new_complexity_rules_can_still_log_in(): void
    {
        $user = User::factory()->create(['role' => 'owner', 'password' => 'legacy-password']);

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'legacy-password',
        ])->assertOk()->assertJsonPath('user.id', $user->id);
    }

    public function test_logout_revokes_the_current_token(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test')->plainTextToken;

        $this->withToken($token)->postJson('/api/logout')->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_unauthenticated_api_requests_without_json_headers_return_401(): void
    {
        $this->get('/api/user')
            ->assertUnauthorized()
            ->assertJson(['message' => 'Unauthenticated.']);
    }

    public function test_deactivating_a_user_revokes_tokens_and_blocks_authenticated_requests(): void
    {
        $owner = User::factory()->create(['role' => 'owner']);
        $staff = User::factory()->create(['role' => 'staff', 'business_id' => $owner->business_id]);
        $ownerToken = $owner->createToken('owner')->plainTextToken;
        $staffAccessToken = $staff->createToken('staff');
        $staffToken = $staffAccessToken->plainTextToken;

        $this->withToken($ownerToken)
            ->patchJson('/api/users/'.$staff->id, ['is_active' => false])
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $staffAccessToken->accessToken->id]);
        $this->app['auth']->forgetGuards();
        $this->withToken($staffToken)->getJson('/api/dashboard')->assertUnauthorized();
        Sanctum::actingAs($staff->fresh());
        $this->getJson('/api/dashboard')->assertForbidden();
        $this->postJson('/api/transactions', [])->assertForbidden();
        $this->assertDatabaseCount('transactions', 0);
    }
}
