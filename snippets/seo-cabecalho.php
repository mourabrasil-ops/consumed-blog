<?php
/**
 * Snippet (Code Snippets): "Descrições e dados para o Google (sistema da clínica)" — rodar em todo o site (front-end).
 * Coloca no <head> de cada página: a descrição da página (meta description) e os dados estruturados da clínica
 * (nome do site, clínica médica, endereço, telefone, horário), lidos de site/seo.json deste repositório
 * (GitHub mourabrasil-ops/consumed-blog). O arquivo é buscado no máximo a cada 15 minutos e guardado no WordPress;
 * se o GitHub estiver fora, usa a última cópia boa. Não muda nada do que o paciente vê na página.
 * Para desligar: desativar este snippet. Mantido pela aba "Site e Google Ads" (aprovado pelo Dr. Gelson, 16/12/2026).
 */
add_action('wp_head', function () {
    if (is_admin()) return;
    $cfg = get_transient('consumed_seo_json');
    if ($cfg === false) {
        $r = wp_remote_get('https://raw.githubusercontent.com/mourabrasil-ops/consumed-blog/main/site/seo.json', ['timeout' => 5]);
        $corpo = (!is_wp_error($r) && wp_remote_retrieve_response_code($r) === 200) ? wp_remote_retrieve_body($r) : '';
        $teste = $corpo !== '' ? json_decode($corpo, true) : null;
        if (is_array($teste) && isset($teste['descricoes'])) {
            $cfg = $corpo;
            update_option('consumed_seo_json_ultimo', $cfg, false);
        } else {
            $cfg = get_option('consumed_seo_json_ultimo', '');
        }
        set_transient('consumed_seo_json', $cfg, 15 * MINUTE_IN_SECONDS);
    }
    $d = $cfg !== '' ? json_decode($cfg, true) : null;
    if (!is_array($d)) return;
    $caminho = wp_parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    if (!$caminho) $caminho = '/';
    if (substr($caminho, -1) !== '/') $caminho .= '/';
    if (!empty($d['descricoes'][$caminho])) {
        echo "\n<meta name=\"description\" content=\"" . esc_attr($d['descricoes'][$caminho]) . "\" />\n";
    }
    if (!empty($d['dados_estruturados']) && is_array($d['dados_estruturados'])) {
        foreach ($d['dados_estruturados'] as $bloco) {
            echo "<script type=\"application/ld+json\">" . wp_json_encode($bloco, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "</script>\n";
        }
    }
}, 2);
