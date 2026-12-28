<?php

declare(strict_types=1);

// Router for `php -S 127.0.0.1:<port>` used by SafeHttpClientSocketTest. Plain PHP: it runs
// in the built-in server process, without the panel or Laravel.
$path = parse_url(is_string($_SERVER['REQUEST_URI'] ?? null) ? $_SERVER['REQUEST_URI'] : '/', PHP_URL_PATH);

switch ($path) {
    case '/json':
        header('Content-Type: application/json');
        echo json_encode(['host' => $_SERVER['HTTP_HOST'] ?? null]);
        break;
    case '/redirect':
        header('Location: http://127.0.0.1:1/never', true, 302);
        break;
    case '/big':
        // No Content-Length: the size cap must hold while streaming.
        header('Content-Type: application/json');
        echo '{"a":"';
        for ($i = 0; $i < 3 * 1024; $i++) {
            echo str_repeat('x', 1024);
            flush();
        }

        echo '"}';
        break;
    case '/slow':
        sleep(12);
        header('Content-Type: application/json');
        echo '{}';
        break;
    default:
        http_response_code(404);
}
