<?php declare(strict_types=1); /** @var array $_ @var \OCP\IL10N $l */ ?>
<div id="ritrovo-admin" class="section">
	<h2><?php p($l->t('Connections')); ?></h2>
	<p class="settings-hint"><?php p($_['server']
		? $l->t('A media server is ready: large calls run through it.')
		: $l->t('No media server: browsers connect directly to each other. That works well for up to about six people.')); ?>
		<?php p($l->n('%n STUN or TURN server in use.', '%n STUN or TURN servers in use.', $_['ice'])); ?></p>
	<?php if ($_['server']): ?>
	<p><code><?php p($_['server']); ?></code> <button id="rtv-test" data-url="<?php p($_['server']); ?>" data-backend="<?php p($_['backend']); ?>"><?php p($l->t('Test the media server')); ?></button> <span id="rtv-tested" role="status"></span></p>
	<?php endif; ?>
	<?php if ($_['talk']): ?>
	<p><input type="checkbox" class="checkbox" id="rtv-usetalk" <?php if ($_['useTalk']) { p('checked'); } ?>>
		<label for="rtv-usetalk"><?php p($l->t('Use the servers already set up for Nextcloud Talk')); ?></label></p>
	<?php endif; ?>
	<p><label for="rtv-stun"><?php p($l->t('STUN servers (host:port, separated by commas)')); ?></label><br>
		<input type="text" id="rtv-stun" value="<?php p($_['stun']); ?>" placeholder="stun.example.org:3478"></p>
	<p><label for="rtv-turn"><?php p($l->t('TURN server (host:port)')); ?></label><br>
		<input type="text" id="rtv-turn" value="<?php p($_['turnHost']); ?>" placeholder="turn.example.org:3478"></p>
	<p><label for="rtv-turnsecret"><?php p($l->t('TURN secret')); ?></label><br>
		<input type="password" autocomplete="new-password" id="rtv-turnsecret" placeholder="<?php p($_['hasTurn'] ? $l->t('Saved. Leave empty to keep it.') : ''); ?>"></p>
	<p><label for="rtv-hpb"><?php p($l->t('Own media server (Nextcloud signaling server address)')); ?></label><br>
		<input type="text" id="rtv-hpb" value="<?php p($_['hpbUrl']); ?>" placeholder="https://cloud.example.org/standalone-signaling"></p>
	<p><label for="rtv-hpbsecret"><?php p($l->t('Media server secret')); ?></label><br>
		<input type="password" autocomplete="new-password" id="rtv-hpbsecret" placeholder="<?php p($_['hasHpb'] ? $l->t('Saved. Leave empty to keep it.') : ''); ?>"></p>
	<p><button id="rtv-save" class="primary"><?php p($l->t('Save')); ?></button> <span id="rtv-saved" role="status"></span></p>
</div>
