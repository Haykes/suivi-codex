<?php

declare(strict_types=1);

namespace App\Dashboard;

use Symfony\Component\Filesystem\Filesystem;

/** Embed only the two assets shipped with the dashboard. */
final readonly class OfflineAssets
{
    public string $css;
    public string $javascript;

    public function __construct(Filesystem $files, string $directory)
    {
        $this->css = self::inline($files->readFile($directory.'/dashboard.css'));
        $this->javascript = self::inline($files->readFile($directory.'/dashboard.js'));
    }

    public function policy(): string
    {
        return implode('; ', [
            "default-src 'none'",
            'script-src '.self::digest($this->javascript),
            'style-src '.self::digest($this->css),
            "style-src-attr 'unsafe-inline'",
            'img-src data:',
            "connect-src 'none'",
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
        ]);
    }

    private static function inline(string $source): string
    {
        // A closing tag would break out of the inline block.
        if ('' === trim($source) || preg_match('~</(?:script|style)\b~i', $source)) {
            throw new \RuntimeException('Ressource invalide pour la page autonome.');
        }

        // Browsers normalize line endings before checking CSP hashes.
        return str_replace(["\r\n", "\r"], "\n", $source);
    }

    private static function digest(string $content): string
    {
        return "'sha256-".base64_encode(hash('sha256', $content, true))."'";
    }
}
