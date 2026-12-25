<?php
declare(strict_types=1);
// The app does not wait for the many scripts of Nextcloud: "async" lets it begin as soon as it has arrived.
/** @var array $_ */
if (function_exists('emit_script_tag')) {
	ob_start();
	emit_script_tag($_['main'], '', 'module');
	$tag = str_replace('<script ', '<script async ', (string)ob_get_clean());
	preg_match('/nonce="[^"]*"/', $tag, $nonce);
}
?>
<div id="roundtable"></div>
<?php if (isset($tag)) {
	foreach ($_['soon'] as $part) { ?>
<link rel="modulepreload" <?php print_unescaped($nonce[0] ?? ''); ?> href="<?php p($part); ?>">
<?php }
	print_unescaped($tag);
}
