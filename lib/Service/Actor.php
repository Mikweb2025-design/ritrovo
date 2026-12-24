<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

/** Who is acting inside a room: a member, a signed-in visitor or a guest. */
final class Actor {
	public function __construct(
		public readonly string $id,
		public readonly string $name,
		public readonly ?string $uid,
		public readonly string $role,
		public readonly ?array $session = null,
	) {
	}

	public function isMember(): bool {
		return $this->role !== 'guest';
	}

	public function isModerator(): bool {
		return $this->role === 'owner' || $this->role === 'moderator';
	}
}
