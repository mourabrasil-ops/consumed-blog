<?php
/**
 * Snippet (Code Snippets): "Origem do paciente (sistema da clínica)" — rodar em todo o site (front-end).
 * Coloca no rodapé de cada página o script site/js/origem.js deste repositório (GitHub mourabrasil-ops/consumed-blog).
 * O script é buscado no GitHub no máximo a cada 15 minutos e guardado no WordPress, então mudanças futuras no script
 * entram no ar sozinhas, sem precisar abrir o painel. Se o GitHub estiver fora, usa a última cópia boa.
 * Para desligar: desativar este snippet. Mantido pela aba "Site e Google Ads" (conta da clínica), 03/12/2026.
 */
add_action('wp_footer', function () {
    if (is_admin()) return;
    $js = get_transient('consumed_origem_js');
    if ($js === false) {
        $r = wp_remote_get('https://raw.githubusercontent.com/mourabrasil-ops/consumed-blog/main/site/js/origem.js', ['timeout' => 5]);
        $corpo = (!is_wp_error($r) && wp_remote_retrieve_response_code($r) === 200) ? wp_remote_retrieve_body($r) : '';
        if ($corpo !== '' && strpos($corpo, '__consumedOrigem') !== false) {
            $js = $corpo;
            update_option('consumed_origem_js_ultimo', $js, false);
        } else {
            $js = get_option('consumed_origem_js_ultimo', '');
        }
        set_transient('consumed_origem_js', $js, 15 * MINUTE_IN_SECONDS);
    }
    if ($js !== '') {
        echo "\n<script id=\"consumed-origem\" data-no-optimize=\"1\" data-no-defer=\"1\" data-cfasync=\"false\">" . str_replace('</script', '<\/script', $js) . "</script>\n";
    }
}, 99);
