<?php

require_once __DIR__ . '/config/cors.php';

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

$cleanUri = rtrim($uri, '/');

$routes = [
    '/api/health'       => __DIR__ . '/health.php',
    '/api/health.php'   => __DIR__ . '/health.php',
    '/api/auth'         => __DIR__ . '/auth.php',
    '/api/auth.php'     => __DIR__ . '/auth.php',
    '/api/courses'      => __DIR__ . '/courses.php',
    '/api/courses.php'  => __DIR__ . '/courses.php',
    '/api/assignments'  => __DIR__ . '/assignments.php',
    '/api/assignments.php' => __DIR__ . '/assignments.php',
    '/api/games'        => __DIR__ . '/games.php',
    '/api/games.php'    => __DIR__ . '/games.php',
    '/api/students'     => __DIR__ . '/students.php',
    '/api/students.php' => __DIR__ . '/students.php',
];

if (isset($routes[$cleanUri])) {
    require $routes[$cleanUri];
    exit;
}

if (strpos($cleanUri, '/api/') === 0) {
    $script = substr($cleanUri, 5);
    $script = preg_replace('/\.php$/', '', $script);
    // Only allow top-level API scripts (e.g. /api/auth), never paths,
    // dot-segments or the router itself (which would recurse forever).
    if (preg_match('/^[A-Za-z0-9_]+$/', $script) && $script !== 'router') {
        $target = __DIR__ . '/' . $script . '.php';
        $real = realpath($target);
        $apiDir = realpath(__DIR__);
        if ($real && $apiDir && strpos($real, $apiDir . DIRECTORY_SEPARATOR) === 0) {
            require $real;
            exit;
        }
    }
}

http_response_code(404);
header('Content-Type: application/json; charset=utf-8');
echo json_encode([
    'error' => 'Endpoint not found',
    'uri' => $uri,
]);
exit;
