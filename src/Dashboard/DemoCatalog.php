<?php

declare(strict_types=1);

namespace App\Dashboard;

use Opis\JsonSchema\CompliantValidator;
use Symfony\Component\Filesystem\Filesystem;

final readonly class DemoCatalog
{
    public function __construct(
        private string $directory,
        private Filesystem $files = new Filesystem(),
        private CompliantValidator $validator = new CompliantValidator(),
    ) {
    }

    public function load(): \stdClass
    {
        // Only the bundled demo is rendered on the server.
        return $this->decode($this->files->readFile($this->directory.'/demo.json'));
    }

    public function decode(string $json): \stdClass
    {
        // Preserve the difference between JSON objects and lists.
        $data = json_decode($json, false, 16, JSON_THROW_ON_ERROR);
        $schema = $this->files->readFile($this->directory.'/demo.schema.json');

        if (!$data instanceof \stdClass || !$this->validator->validate($data, $schema)->isValid()) {
            throw new \UnexpectedValueException('Les données de démonstration ne respectent pas le format attendu.');
        }

        return $data;
    }
}
