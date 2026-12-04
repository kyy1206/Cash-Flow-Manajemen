<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request, NotificationService $notificationService): JsonResponse
    {
        $validated = $request->validate([
            'category' => ['sometimes', 'in:all,approval,reconciliation,budget,subscription,debt'],
            'status' => ['sometimes', 'in:all,unread,read'],
            'search' => ['sometimes', 'string', 'max:255'],
        ]);

        $notificationService->syncUpcomingSubscriptionReminders($request->user());
        $userNotifications = $request->user()->notifications();
        if ($request->user()->isRole('staff')) {
            $userNotifications->whereNotIn('type', [
                'debt_escalation',
                'debt_follow_up',
                'debt_approval_pending',
                'debt_approval_decided',
            ]);
        }
        $unreadCount = (clone $userNotifications)->whereNull('read_at')->count();
        $summary = [
            'total' => (clone $userNotifications)->count(),
            'unread_count' => $unreadCount,
            'budget_count' => (clone $userNotifications)
                ->whereIn('type', ['budget_warning', 'budget_critical', 'budget_overbudget', 'budget_adjustment_request'])
                ->count(),
            'subscription_count' => (clone $userNotifications)
                ->where('type', 'subscription_due')
                ->count(),
            'debt_count' => (clone $userNotifications)
                ->whereIn('type', ['debt_escalation', 'debt_follow_up', 'debt_approval_pending', 'debt_approval_decided'])
                ->count(),
            'approval_count' => (clone $userNotifications)
                ->whereIn('type', ['expense_request_pending', 'transaction_owner_review'])
                ->count(),
            'reconciliation_count' => (clone $userNotifications)
                ->where('type', 'reconciliation_pending')
                ->count(),
        ];

        $notifications = clone $userNotifications;
        if (($validated['category'] ?? 'all') === 'approval') {
            $notifications->whereIn('type', ['expense_request_pending', 'transaction_owner_review', 'transaction_owner_approved', 'transaction_owner_revision']);
        } elseif (($validated['category'] ?? 'all') === 'reconciliation') {
            $notifications->where('type', 'reconciliation_pending');
        } elseif (($validated['category'] ?? 'all') === 'budget') {
            $notifications->whereIn('type', ['budget_warning', 'budget_critical', 'budget_overbudget', 'budget_adjustment_request']);
        } elseif (($validated['category'] ?? 'all') === 'subscription') {
            $notifications->where('type', 'subscription_due');
        } elseif (($validated['category'] ?? 'all') === 'debt') {
            $notifications->whereIn('type', ['debt_escalation', 'debt_follow_up', 'debt_approval_pending', 'debt_approval_decided']);
        }

        if (($validated['status'] ?? 'all') === 'unread') {
            $notifications->whereNull('read_at');
        } elseif (($validated['status'] ?? 'all') === 'read') {
            $notifications->whereNotNull('read_at');
        }

        if (isset($validated['search'])) {
            $search = $validated['search'];
            $notifications->where(function ($query) use ($search): void {
                $query->where('message', 'like', '%'.$search.'%')
                    ->orWhere('type', 'like', '%'.$search.'%');
            });
        }

        $notifications = $notifications->latest()->paginate(30);

        return response()->json([
            'data' => $notifications,
            'unread_count' => $unreadCount,
            'summary' => $summary,
        ]);
    }

    public function markRead(Request $request, Notification $notification): JsonResponse
    {
        $notification = $request->user()->notifications()->findOrFail($notification->id);
        $notification->markAsRead();

        return response()->json(['data' => $notification->fresh()]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->notifications()
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'message' => 'Semua notifikasi telah ditandai dibaca.',
            'unread_count' => 0,
        ]);
    }
}
