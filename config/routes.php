<?php

declare(strict_types=1);

use App\Controller\DashboardController;
use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;

return static function (RoutingConfigurator $routes): void {
    $routes->add('dashboard', '/')->controller(DashboardController::class)->methods(['GET']);
};
