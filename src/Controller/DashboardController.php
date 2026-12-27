<?php

declare(strict_types=1);

namespace App\Controller;

use App\Dashboard\DemoCatalog;
use App\Dashboard\OfflineAssets;
use Symfony\Component\HttpFoundation\Response;
use Twig\Environment;

final readonly class DashboardController
{
    public function __construct(
        private Environment $twig,
        private DemoCatalog $catalog,
        private ?OfflineAssets $offline = null,
    ) {
    }

    public function __invoke(): Response
    {
        return new Response($this->twig->render('dashboard.html.twig', [
            'demo' => $this->catalog->load(),
            'offline' => $this->offline,
        ]));
    }
}
