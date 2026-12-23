<?php
namespace OCA\RtvSpeech;
use OCP\TaskProcessing\ISynchronousProvider;
class Translate implements ISynchronousProvider {
 public function getId(): string { return 'rtvspeech-tr'; } public function getName(): string { return 'Test translation'; } public function getTaskTypeId(): string { return 'core:text2text:translate'; } public function getExpectedRuntime(): int { return 3; }
 public function getOptionalInputShape(): array { return []; } public function getOptionalOutputShape(): array { return []; } public function getInputShapeEnumValues(): array { return []; } public function getInputShapeDefaults(): array { return []; } public function getOptionalInputShapeEnumValues(): array { return []; } public function getOptionalInputShapeDefaults(): array { return []; } public function getOutputShapeEnumValues(): array { return []; } public function getOptionalOutputShapeEnumValues(): array { return []; }
 public function process(?string $userId, array $input, callable $reportProgress): array { usleep(900000); return ['output' => '«' . $input['origin_language'] . '-' . $input['target_language'] . '» ' . $input['input']]; }
}
