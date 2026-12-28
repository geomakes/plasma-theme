<?php

declare(strict_types=1);

/*
 * Merges one area's translation file into the single `messages` group the theme loads.
 *
 *   php scripts/merge-lang-group.php <group>
 *
 * Source (what you edit):  resources/lang/{en,es}/<group>.php  (flat array of strings)
 * Target (what the Panel serves): resources/lang/{en,es}/messages.php → ['<group>' => [...]]
 *
 * Why one namespace: the Panel locale endpoint accepts ONE namespace per request; i18next batches
 * several namespaces into `namespace=a+b` → HTTP 422. Everything therefore lives in the single
 * `ext-plasma-theme::messages` namespace and `useT('<group>')` looks up `<group>.<key>`.
 * The script takes an exclusive lock so two merges at the same time cannot lose data.
 */

$group = $argv[1] ?? null;

if (! is_string($group) || preg_match('/^[a-z][a-z0-9_]{0,48}$/', $group) !== 1) {
    fwrite(STDERR, "Usage: php scripts/merge-lang-group.php <group>  (e.g. server_dashboard)\n");
    exit(1);
}

$root = dirname(__DIR__).'/resources/lang';

function export_php(mixed $value, int $indent = 0): string
{
    if (! is_array($value)) {
        return var_export($value, true);
    }
    $pad = str_repeat('    ', $indent);
    $lines = [];
    foreach ($value as $key => $item) {
        $lines[] = str_repeat('    ', $indent + 1).var_export($key, true).' => '.export_php($item, $indent + 1).',';
    }

    return "[\n".implode("\n", $lines)."\n".$pad.']';
}

$lock = fopen(sys_get_temp_dir().'/plasma-merge-lang.lock', 'c');
if ($lock === false) {
    fwrite(STDERR, "cannot open the lock file\n");
    exit(1);
}
flock($lock, LOCK_EX);

try {
    foreach (['en', 'es'] as $locale) {
        $source = $root.'/'.$locale.'/'.$group.'.php';
        if (! is_file($source)) {
            fwrite(STDERR, "missing source: {$source}\n");
            exit(1);
        }
        $entries = require $source;
        if (! is_array($entries)) {
            fwrite(STDERR, "{$source} must return an array\n");
            exit(1);
        }

        $target = $root.'/'.$locale.'/messages.php';
        $messages = require $target;
        $messages[$group] = $entries;
        $body = "<?php\n\ndeclare(strict_types=1);\n\nreturn ".export_php($messages).";\n";
        file_put_contents($target, $body);
        echo $locale, ': merged group ', $group, ' (', count($entries), " keys)\n";
    }
} finally {
    flock($lock, LOCK_UN);
    fclose($lock);
}
