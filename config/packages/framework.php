<?php

declare(strict_types=1);

use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

return static function (ContainerConfigurator $container): void {
    $container->extension('framework', [
        'http_method_override' => false,
        'secret' => '%env(APP_SECRET)%',
        'session' => false,
        'test' => 'test' === $container->env(),
        'router' => ['utf8' => true],
        'php_errors' => ['log' => true],
    ]);
    $container->extension('twig', [
        'default_path' => '%kernel.project_dir%/templates',
        'strict_variables' => true,
    ]);
};
