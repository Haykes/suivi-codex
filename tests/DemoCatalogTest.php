<?php

declare(strict_types=1);

namespace App\Tests;

use App\Dashboard\DemoCatalog;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class DemoCatalogTest extends TestCase
{
    private const array THREAD = [
        'state' => 'live',
        'action' => 'command',
        'agents' => 1,
        'age' => 0,
        'context' => null,
    ];

    private DemoCatalog $catalog;

    protected function setUp(): void
    {
        $this->catalog = new DemoCatalog(dirname(__DIR__).'/data');
    }

    /** @return array<string, mixed> */
    private static function device(): array
    {
        return [
            'id' => 'desktop',
            'name' => 'PC',
            'active' => true,
            'activity' => array_fill(0, 24, 0),
            'threads' => [self::THREAD],
        ];
    }

    public function testBundledDemoIsValid(): void
    {
        self::assertObjectHasProperty('devices', $this->catalog->load());
    }

    public function testBoundariesAndMissingContext(): void
    {
        $threads = array_fill(0, 220, self::THREAD);
        $threads[1]['context'] = 0;
        $threads[2]['context'] = 100;
        $threads[2]['agents'] = 999;
        $threads[2]['age'] = 525_600;

        $device = self::device();
        $device['activity'] = array_fill(0, 24, 1_000_000);
        $device['threads'] = $threads;
        $json = json_encode(['devices' => [$device]], JSON_THROW_ON_ERROR);

        self::assertSame($json, json_encode($this->catalog->decode($json), JSON_THROW_ON_ERROR));
    }

    /** @return iterable<string, array{mixed}> */
    public static function invalidCatalogs(): iterable
    {
        $device = self::device();
        yield 'non-object root' => [null];
        yield 'unknown root field' => [['devices' => [$device], 'message' => 'private']];
        yield 'no devices' => [['devices' => []]];
        yield 'duplicate ID' => [['devices' => [$device, $device]]];
        yield 'invalid second device' => [['devices' => [$device, ['id' => 'laptop']]]];
    }

    #[DataProvider('invalidCatalogs')]
    public function testInvalidCatalogIsRejected(mixed $catalog): void
    {
        $this->expectException(\UnexpectedValueException::class);
        $this->catalog->decode(json_encode($catalog, JSON_THROW_ON_ERROR));
    }

    /** @return iterable<string, array{string, mixed}> */
    public static function invalidDeviceFields(): iterable
    {
        yield 'invalid ID' => ['id', 'bad id'];
        yield 'empty name' => ['name', ' '];
        yield 'integer instead of flag' => ['active', 1];
        yield 'extra device field' => ['path', 'private'];
        yield 'missing hours' => ['activity', [1, 2, 3]];
        yield 'negative activity' => ['activity', array_fill(0, 24, -1)];
        yield 'activity overflow' => ['activity', array_fill(0, 24, 1_000_001)];
        yield 'object instead of list' => ['threads', new \stdClass()];
        yield 'too many threads' => ['threads', array_fill(0, 221, self::THREAD)];
    }

    #[DataProvider('invalidDeviceFields')]
    public function testInvalidDeviceIsRejected(string $field, mixed $value): void
    {
        $device = self::device();
        $device[$field] = $value;
        $this->assertRejected($device);
    }

    /** @return iterable<string, array{string, mixed}> */
    public static function invalidThreadFields(): iterable
    {
        yield 'unknown state' => ['state', 'pending'];
        yield 'unknown action' => ['action', 'other'];
        yield 'private content' => ['message', 'private'];
        yield 'negative age' => ['age', -1];
        yield 'old signal' => ['age', 525_601];
        yield 'too many agents' => ['agents', 1000];
        yield 'context over 100%' => ['context', 101];
        yield 'numeric string' => ['context', '80'];
    }

    #[DataProvider('invalidThreadFields')]
    public function testInvalidThreadIsRejected(string $field, mixed $value): void
    {
        $thread = self::THREAD;
        $thread[$field] = $value;
        $this->assertRejected(['threads' => [$thread]] + self::device());
    }

    public function testRequiredKeyCannotBeReplacedByAnother(): void
    {
        $thread = self::THREAD;
        unset($thread['context']);
        $thread['message'] = 'private';
        $this->assertRejected(['threads' => [$thread]] + self::device());
    }

    /** @param array<string, mixed> $device */
    private function assertRejected(array $device): void
    {
        $this->expectException(\UnexpectedValueException::class);
        $this->catalog->decode(json_encode(['devices' => [$device]], JSON_THROW_ON_ERROR));
    }
}
