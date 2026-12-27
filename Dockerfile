# syntax=docker/dockerfile:1
FROM composer:2 AS dependencies
WORKDIR /app
COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache \
    composer install --no-dev --no-autoloader --no-scripts --no-plugins --no-interaction --no-progress

FROM dependencies AS source
COPY src/ src/
COPY config/ config/
COPY bin/ bin/
COPY data/demo.json data/demo.json
COPY data/demo.schema.json data/demo.schema.json
COPY public/ public/
COPY templates/ templates/
RUN composer dump-autoload --classmap-authoritative --no-dev --no-scripts --no-plugins

FROM source AS static-builder
RUN sh bin/with-secret php bin/export.php

FROM scratch AS pages
COPY --from=static-builder /app/dist/ /

FROM dependencies AS test-dependencies
RUN --mount=type=cache,target=/tmp/cache COMPOSER_CACHE_DIR=/tmp/cache \
    composer install --no-scripts --no-plugins --no-interaction --no-progress

# Test on the same PHP version as the web service.
FROM php:8.4-apache-bookworm AS check
WORKDIR /app
COPY --from=source /app/ ./
COPY --from=test-dependencies /app/vendor/ vendor/
COPY tests/*.php tests/
COPY phpunit.xml.dist phpstan.neon.dist .php-cs-fixer.dist.php ./
ENV APP_ENV=test
ENTRYPOINT ["sh", "bin/with-secret"]

FROM php:8.4-apache-bookworm AS web
ENV APP_ENV=prod
WORKDIR /var/www/html
RUN a2enmod headers \
    && echo 'Listen 8080' > /etc/apache2/ports.conf \
    && echo 'ServerName localhost' > /etc/apache2/conf-enabled/servername.conf \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && echo 'expose_php=Off' > "$PHP_INI_DIR/conf.d/app.ini" \
    && mkdir -p var /var/run/apache2 /var/lock/apache2 \
    && chown www-data:www-data var /var/run/apache2 /var/lock/apache2
COPY docker/suivi.conf /etc/apache2/sites-available/000-default.conf
COPY --from=source /app/ ./
USER www-data
RUN sh bin/with-secret php bin/console cache:warmup
CMD ["sh", "bin/with-secret", "apache2-foreground"]
EXPOSE 8080
