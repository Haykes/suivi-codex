<?php

declare(strict_types=1);

use App\Kernel;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\HttpFoundation\Request;

$root = dirname(__DIR__);
require $root.'/vendor/autoload.php';

// Only the export environment embeds scripts and styles.
$kernel = new Kernel('export', false);
$request = Request::create('/');
$response = $kernel->handle($request);
$kernel->terminate($request, $response);

$html = $response->getContent();
if (!$response->isOk() || false === $html || !str_contains($html, 'id="suivi-app"')
    || !str_contains($html, 'http-equiv="Content-Security-Policy"')) {
    throw new RuntimeException('Le tableau de démonstration est incomplet.');
}

$files = new Filesystem();
$files->dumpFile($root.'/dist/index.html', $html);
$files->dumpFile($root.'/dist/.nojekyll', '');
