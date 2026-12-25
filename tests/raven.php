<?php
/** What a raven hears, without a server around it: php tests/raven.php */
require __DIR__ . '/../lib/Service/RavenService.php';
use OCA\RoundTable\Service\RavenService as R;
$bad = 0;
$is = function (bool $ok, string $what) use (&$bad): void { echo $ok ? 'ok   ' : 'FAIL ', $what, "\n"; $bad += $ok ? 0 : 1; };
$is(R::called('Das sollte Anna machen.', 'Anna Berger') === 'anna', 'a first name');
$is(R::called('Annas Vorschlag war gut', 'Anna Berger') === 'annas', 'a genitive');
$is(R::called('Frag doch Frau Berger', 'Anna Berger') === 'berger', 'a family name');
$is(R::called('Wir annullieren das', 'Anna Berger') === '', 'not inside of another word');
$is(R::called('Chiediamo a Danielle', 'Daniele Rossi') === 'danielle', 'one letter too many');
$is(R::called('Daniela kommt später', 'Daniele Rossi', ['daniela']) === '', 'somebody else here has that name');
$is(R::called('das ist eine marke', 'Marco') === '', 'two letters off is another word');
$is(R::called('José viene mañana', 'Jose') === 'jose', 'accents do not matter');
$is(R::called('Ok', 'Li') === '', 'very short names are left alone');
$is(R::called('Die Kosten von der Halle', 'Ursula von der Leyen') === '' && R::called('Frau Leyen kommt', 'Ursula von der Leyen') === 'leyen', 'not every “von”');
$is(R::about('Die Budgets sind knapp', 'budget, Berlin') === 'budget', 'a chosen word in the plural');
$is(R::about('the article is fine', 'art') === '', 'a short word only as a whole');
$is(R::about('Il nuovo sito web è pronto.', 'nuovo sito') === 'nuovo sito', 'two words together');
$is(R::about('Straße gesperrt', 'strasse') === 'strasse', 'sharp s');
$is(R::about('anything', '') === '' && R::about('', 'x') === '', 'nothing is nothing');
echo 'FAILED ', $bad, "\n"; exit($bad ? 1 : 0);
