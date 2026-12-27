<?php

declare(strict_types=1);

use PhpCsFixer\Config;
use PhpCsFixer\Finder;

$finder = Finder::create()
    ->in([__DIR__.'/config', __DIR__.'/public', __DIR__.'/src', __DIR__.'/tests'])
    ->append([__DIR__.'/bin/console', __DIR__.'/bin/export.php', __FILE__]);

return (new Config())
    ->setRules(['@Symfony' => true])
    ->setUsingCache(false)
    ->setFinder($finder);
