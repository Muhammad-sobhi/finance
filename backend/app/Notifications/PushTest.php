<?php

namespace App\Notifications;

use App\Models\User;
use App\Notifications\Concerns\PushesToDevices;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushMessage;

/** "Send a test" from Settings: push only, through the same queue as real alerts so it proves the whole path. */
class PushTest extends Notification implements ShouldQueue
{
    use PushesToDevices, Queueable;

    public function via(User $user): array
    {
        return array_filter([$this->pushChannel($user)]);
    }

    public function toWebPush(User $user, $notification): WebPushMessage
    {
        return $this->pushMessage($user, __('notices.push_test.title', [], $user->locale), __('notices.push_test.body', [], $user->locale), 'push-test', '/notifications');
    }
}
