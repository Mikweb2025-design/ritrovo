<?php

declare(strict_types=1);
/**
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\RoundTable\Service;

/** Tells in which language something was said, so that nobody has to choose it first. */
class Tongue {
	/** Small words that hardly any sentence does without. */
	private const WORDS = [
		'de' => 'der die das und ist nicht ich wir ihr sie es ein eine einen den dem zu mit auf für von haben hat sind auch noch dann aber oder wenn was wie jetzt heute morgen guten ja nein mal schon kann können machen bitte danke zusammen uns sich im am',
		'en' => 'the and is are was not you we they it this that to of in for with have has be can will what how now today tomorrow good yes but or if so there our your my please thank thanks need everybody do does on at',
		'it' => 'il lo la gli le e è un una uno di che non per con sono siamo hai ho ha abbiamo ci si mi ti questo questa come cosa adesso oggi domani buongiorno ciao grazie anche ma o se più dei della del nel alla tutti va bene ancora allora quindi',
		'fr' => 'le la les et est un une des du de que qui ne pas je nous vous ils elle on ce cette pour avec dans sur sont avons bonjour merci oui non mais ou si plus aussi aujourd hui demain bien tout tous au aux',
		'es' => 'el la los las y es un una de que no por para con en somos estamos tenemos hay yo nosotros usted esto esta como qué ahora hoy mañana buenos días hola gracias sí pero o si más muy también todos del al bien',
		'pt' => 'o os as e é um uma de que não por para com em somos estamos temos há eu nós você isto esta como agora hoje amanhã bom dia olá obrigado sim mas ou se mais muito também todos do da ao bem',
		'nl' => 'de het een en is niet ik wij we jij je zij ze van met voor op aan hebben heeft zijn ook nog dan maar of als wat hoe nu vandaag morgen goedemorgen ja nee kan kunnen graag dank bedankt allemaal ons er dit dat',
	];
	private const SCRIPTS = ['ja' => '/[\x{3040}-\x{30ff}]/u', 'ko' => '/[\x{ac00}-\x{d7af}]/u', 'zh' => '/[\x{4e00}-\x{9fff}]/u', 'uk' => '/[іїєґ]/iu', 'ru' => '/[а-я]/iu', 'el' => '/[α-ω]/iu', 'ar' => '/[\x{0600}-\x{06ff}]/u', 'he' => '/[\x{0590}-\x{05ff}]/u', 'th' => '/[\x{0e00}-\x{0e7f}]/u', 'hi' => '/[\x{0900}-\x{097f}]/u'];

	/** Empty when the text is too short or too mixed to be sure. */
	public static function guess(string $text): string {
		foreach (self::SCRIPTS as $l => $re) {
			if (preg_match_all($re, $text) > 2) {
				return $l;
			}
		}
		$words = preg_split('/[^\p{L}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];
		$hits = [];
		foreach (self::WORDS as $l => $known) {
			$hits[$l] = count(array_intersect($words, explode(' ', $known)));
		}
		arsort($hits);
		[$first, $second] = array_values($hits);
		return $first >= 2 && $first > $second ? (string)array_key_first($hits) : '';
	}
}
