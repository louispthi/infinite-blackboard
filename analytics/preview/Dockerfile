FROM alpine:3.22
RUN --mount=type=secret,id=certs if [ -f /run/secrets/certs ]; then export SSL_CERT_FILE=/run/secrets/certs; fi; apk add --no-cache php84 php84-pdo_mysql && ln -sf /usr/bin/php84 /usr/local/bin/php
WORKDIR /app/public
COPY *.html *.js *.css *.pdf insights.php ./
COPY assets/ ./assets/
COPY analytics/ /app/analytics/
COPY analytics/preview/config.php /app/blackboard-private.php
CMD ["sh","-ec","php /app/analytics/preview/seed.php && exec php -S 0.0.0.0:8090 -t /app/public 2>/dev/null"]
