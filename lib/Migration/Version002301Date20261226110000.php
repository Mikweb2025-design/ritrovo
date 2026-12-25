<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** What somebody from outside answered to the invitation. */
class Version002301Date20261226110000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
		/** @var ISchemaWrapper $schema */
		$schema = $schemaClosure();
		$t = $schema->getTable('rtv_guests');
		if ($t->hasColumn('rsvp')) {
			return null;
		}
		$t->addColumn('rsvp', Types::STRING, ['notnull' => false, 'length' => 12, 'default' => '']);
		return $schema;
	}
}
