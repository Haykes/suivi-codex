<?php

declare(strict_types=1);

use App\Controller\DashboardController;
use App\Dashboard\DemoCatalog;
use App\Dashboard\OfflineAssets;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

return static function (ContainerConfigurator $container): void {
    $services = $container->services()->defaults()->autowire()->autoconfigure();
    $services->set(DemoCatalog::class)->arg('$directory', '%kernel.project_dir%/data');
    $services->set(DashboardController::class)->tag('controller.service_arguments');

    if ('export' === $container->env()) {
        $services->set(OfflineAssets::class)->arg('$directory', '%kernel.project_dir%/public/assets');
    }
};
