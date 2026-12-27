<?php

declare(strict_types=1);

namespace App\Tests;

use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class DashboardTest extends WebTestCase
{
    public function testDashboardIsAnonymousAndSelfHosted(): void
    {
        $browser = self::createClient();
        $browser->request('GET', '/');
        self::assertResponseIsSuccessful();
        self::assertSelectorCount(1, '#suivi-app');
        self::assertSelectorCount(1, 'script[src="assets/dashboard.js"]');
        self::assertSelectorCount(1, 'link[href="assets/dashboard.css"]');
        self::assertSelectorCount(0, 'script[src^="http"], link[href^="http"]');
        self::assertFalse($browser->getResponse()->headers->has('Set-Cookie'));
    }

    public function testDashboardDoesNotAcceptUploads(): void
    {
        $browser = self::createClient();
        $browser->request('POST', '/');
        self::assertResponseStatusCodeSame(405);
    }

    public function testQueryParametersCannotEnableOfflineMode(): void
    {
        $browser = self::createClient();
        $browser->request('GET', '/?offline=1&env=export');

        self::assertResponseIsSuccessful();
        self::assertSelectorCount(1, 'script[src="assets/dashboard.js"]');
        self::assertSelectorCount(0, 'script:not([src]), style');
    }

    public function testNoTelemetryEndpoint(): void
    {
        $browser = self::createClient();
        $browser->request('POST', '/api/pulse');
        self::assertResponseStatusCodeSame(404);
    }
}
