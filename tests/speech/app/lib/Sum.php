<?php
namespace OCA\RtvSpeech;
use OCP\TaskProcessing\ISynchronousProvider;
class Sum implements ISynchronousProvider {
 public function getId(): string { return 'rtvspeech-s'; } public function getName(): string { return 'Test'; } public function getTaskTypeId(): string { return 'core:text2text:summary'; } public function getExpectedRuntime(): int { return 3; }
 public function getOptionalInputShape(): array { return []; } public function getOptionalOutputShape(): array { return []; } public function getInputShapeEnumValues(): array { return []; } public function getInputShapeDefaults(): array { return []; } public function getOptionalInputShapeEnumValues(): array { return []; } public function getOptionalInputShapeDefaults(): array { return []; } public function getOutputShapeEnumValues(): array { return []; } public function getOptionalOutputShapeEnumValues(): array { return []; }
 public function process(?string $userId, array $input, callable $reportProgress): array { $b = $input['input']; $r = file_get_contents('http://host.docker.internal:8496/sum', false, stream_context_create(['http' => ['method' => 'POST', 'content' => $b, 'timeout' => 60]])); if ($r === false) throw new \OCP\TaskProcessing\Exception\ProcessingException('down'); return ['output' => $r]; }
}
