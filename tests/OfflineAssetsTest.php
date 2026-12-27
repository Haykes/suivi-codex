<?php

declare(strict_types=1);

namespace App\Tests;

use App\Dashboard\OfflineAssets;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Filesystem\Filesystem;

final class OfflineAssetsTest extends TestCase
{
    public function testPolicyMatchesNormalizedAssets(): void
    {
        $files = $this->createStub(Filesystem::class);
        $files->method('readFile')->willReturnMap([
            ['/assets/dashboard.css', "body {}\r\n"],
            ['/assets/dashboard.js', "run();\r"],
        ]);

        $assets = new OfflineAssets($files, '/assets');
        self::assertSame("body {}\n", $assets->css);
        self::assertSame("run();\n", $assets->javascript);

        $policy = $assets->policy();
        foreach (['script' => $assets->javascript, 'style' => $assets->css] as $kind => $content) {
            $hash = base64_encode(hash('sha256', $content, true));
            self::assertStringContainsString("$kind-src 'sha256-$hash'", $policy);
        }
        self::assertStringContainsString("connect-src 'none'", $policy);
    }

    /** @return iterable<string, array{string, string}> */
    public static function invalidAssets(): iterable
    {
        yield 'empty stylesheet' => [' ', 'run();'];
        yield 'empty script' => ['body {}', ''];
        yield 'closing style tag' => ['</style>', 'run();'];
        yield 'closing script tag' => ['body {}', '"</ScRiPt >"'];
    }

    #[DataProvider('invalidAssets')]
    public function testInvalidInlineAssetIsRejected(string $css, string $js): void
    {
        $files = $this->createStub(Filesystem::class);
        $files->method('readFile')->willReturn($css, $js);

        $this->expectException(\RuntimeException::class);
        new OfflineAssets($files, '/assets');
    }
}
