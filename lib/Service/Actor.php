<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

/** Who is acting inside a room: a member, a signed-in visitor or a guest. */
final class Actor {
	public readonly string $name;

	public function __construct(
		public readonly string $id,
		string $name,
		public readonly ?string $uid,
		public readonly string $role,
		public readonly ?array $session = null,
	) {
		$this->name = mb_substr($name, 0, 120); // a directory may know longer names than the tables do
	}

	public function isMember(): bool {
		return $this->role !== 'guest';
	}

	public function isModerator(): bool {
		return $this->role === 'owner' || $this->role === 'moderator';
	}
}
