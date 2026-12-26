<?php

namespace App\Notifications\Concerns;

use App\Models\User;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/** Phone / browser push, shared by every notification that reaches a user's own devices. */
trait PushesToDevices
{
    /** The push channel when this user has at least one subscribed device. */
    private function pushChannel(User $user): ?string
    {
        return $user->pushSubscriptions()->exists() ? WebPushChannel::class : null;
    }

    private function pushMessage(User $user, string $title, string $body, string $tag, string $path): WebPushMessage
    {
        return (new WebPushMessage)
            ->title($title)
            ->body($body)
            ->icon('/icon-192.png')
            ->badge('/badge-96.png')
            ->lang($user->locale)
            ->dir($user->locale === 'ar' ? 'rtl' : 'ltr')
            ->tag($tag)
            // `unread` becomes the number on the installed app's icon.
            ->data(['url' => $path, 'unread' => $user->unreadNotifications()->count()])
            // High urgency wakes a sleeping phone; after two days offline the alert is stale.
            ->options(['TTL' => 2 * 24 * 60 * 60, 'urgency' => 'high']);
    }
}
