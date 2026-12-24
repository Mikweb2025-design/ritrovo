<?php declare(strict_types=1); /** @var array $_ @var \OCP\IL10N $l */ ?>
<div id="roundtable-admin" class="section">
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
	<h3><?php p($l->t('Captions while people speak')); ?></h3>
	<p class="settings-hint"><?php p($_['isLive'] ? $l->t('Ready: the captions follow the speaker.') : $l->t('The preferred speech recognition is too slow to follow a speaker. Captions only appear after each sentence is written down.')); ?></p>
	<?php if ($_['quick'] && $_['ai']['speech'] === ''): ?>
	<p><label for="rtv-live"><?php p($l->t('Fast speech recognition for the call')); ?></label><br>
		<select id="rtv-live"><option value=""><?php p($l->t('The preferred one of this Nextcloud')); ?></option>
		<?php foreach ($_['quick'] as $id => $name): ?><option value="<?php p($id); ?>" <?php if ($_['live'] === (string)$id) { p('selected'); } ?>><?php p($name); ?></option><?php endforeach; ?></select><br>
		<small><?php p($l->t('Voices go to the service chosen here. After the call the preferred recognition listens once more and improves the transcript.')); ?></small></p>
	<?php endif; ?>
	<p><button id="rtv-save" class="primary"><?php p($l->t('Save')); ?></button> <span id="rtv-saved" role="status"></span></p>
</div>
<div id="roundtable-ai" class="section" data-ai="<?php p(json_encode($_['ai'])); ?>">
	<h2><?php p($l->t('AI services')); ?></h2>
	<p class="settings-hint"><?php p($l->t('Connect the AI you like. It writes down what is said while people speak, translates it, sums meetings up and answers questions about them.')); ?></p>
	<div id="rtv-ais"></div>
	<p id="rtv-aiadd"></p>
	<div id="rtv-aiuse"></div>
	<p><input type="checkbox" class="checkbox" id="rtv-autominutes" <?php if ($_['autoMinutes']) { p('checked'); } ?>>
		<label for="rtv-autominutes"><?php p($l->t('After every call with a transcript, write detailed meeting notes with all to-dos and mail them to the members of the room')); ?></label></p>
	<p class="settings-hint"><?php p($l->t('What is said in a call is sent to the service chosen here, but only while the transcript is on. Tell the people taking part where it goes.')); ?></p>
	<p><button id="rtv-aisave" class="primary"><?php p($l->t('Save')); ?></button> <span id="rtv-aisaved" role="status"></span></p>
</div>
