<?php
namespace OCA\RtvSpeech;
use OCP\TaskProcessing\IProvider;
/** Like Local Whisper: thorough, but only answers when its worker gets around to it (see worker.php). */
class Slow implements IProvider {
 public function getId(): string { return 'rtvspeech-slow'; } public function getName(): string { return 'Slow test'; } public function getTaskTypeId(): string { return 'core:audio2text'; } public function getExpectedRuntime(): int { return 120; }
 public function getOptionalInputShape(): array { return []; } public function getOptionalOutputShape(): array { return []; } public function getInputShapeEnumValues(): array { return []; } public function getInputShapeDefaults(): array { return []; } public function getOptionalInputShapeEnumValues(): array { return []; } public function getOptionalInputShapeDefaults(): array { return []; } public function getOutputShapeEnumValues(): array { return []; } public function getOptionalOutputShapeEnumValues(): array { return []; }
}
