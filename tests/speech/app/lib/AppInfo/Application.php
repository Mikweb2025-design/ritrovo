<?php
namespace OCA\RtvSpeech\AppInfo;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\{IBootstrap, IBootContext, IRegistrationContext};
class Application extends App implements IBootstrap {
	public function __construct() { parent::__construct('rtvspeech'); }
	public function register(IRegistrationContext $c): void {
		$c->registerTaskProcessingProvider(\OCA\RtvSpeech\Speech::class);
		$c->registerTaskProcessingProvider(\OCA\RtvSpeech\Slow::class);
		$c->registerTaskProcessingProvider(\OCA\RtvSpeech\Translate::class);
		$c->registerTaskProcessingProvider(\OCA\RtvSpeech\Sum::class);
	}
	public function boot(IBootContext $c): void {}
}
