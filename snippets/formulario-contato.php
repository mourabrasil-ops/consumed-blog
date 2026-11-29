// Formulário "Mande uma mensagem" (Consumed) — leve, sem plugin.
// Uso: [cx_contato_form origem="inicio"]  |  Mensagens ficam em Painel > Mensagens do site e vão por e-mail para contato@cmdolhos.com.br
if (!defined('CX_CONTATO_PARA')) define('CX_CONTATO_PARA', 'contato@cmdolhos.com.br');

add_action('init', function () {
	register_post_type('cx_mensagem', array(
		'labels' => array('name' => 'Mensagens do site', 'singular_name' => 'Mensagem do site', 'menu_name' => 'Mensagens do site'),
		'public' => false, 'show_ui' => true, 'show_in_menu' => true, 'menu_icon' => 'dashicons-email-alt', 'menu_position' => 25,
		'supports' => array('title', 'editor'), 'capability_type' => 'post',
		'capabilities' => array('create_posts' => 'do_not_allow'), 'map_meta_cap' => true,
	));
});

function cx_contato_assuntos() {
	return array(
		'agendamento' => 'Agendamento ou dúvida sobre consulta',
		'cirurgia'    => 'Cirurgia',
		'convenio'    => 'Convênio',
		'documentos'  => 'Laudos, relatórios ou documentos',
		'empresa'     => 'Empresa ou parceria',
		'outro'       => 'Outro assunto',
	);
}

add_action('rest_api_init', function () {
	register_rest_route('consumed/v1', '/contato', array(
		'methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'cx_contato_receber',
	));
});

function cx_contato_receber(WP_REST_Request $req) {
	$ajax = ($req->get_header('x-cx-form') === '1');
	$p = $req->get_params();
	$volta = esc_url_raw(isset($p['volta']) ? $p['volta'] : home_url('/'));
	$resp = function ($ok, $msg, $code = 200) use ($ajax, $volta) {
		if ($ajax) return new WP_REST_Response(array('ok' => $ok, 'msg' => $msg), $code);
		$url = add_query_arg('cxmsg', $ok ? 'ok' : 'erro', $volta) . '#mensagem';
		return new WP_REST_Response(null, 303, array('Location' => $url));
	};

	// Anti-spam: campo isca, tempo mínimo de preenchimento, limite por IP
	if (!empty($p['site_url_x'])) return $resp(true, 'ok');
	$t = isset($p['t']) ? intval($p['t']) : 0;
	if ($t > 0 && (time() - $t) < 4) return $resp(false, 'Por favor, aguarde alguns segundos e envie de novo.', 400);
	$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
	$k = 'cx_ct_' . md5($ip);
	$n = intval(get_transient($k));
	if ($n >= 5) return $resp(false, 'Muitas mensagens em pouco tempo. Tente mais tarde ou chame no WhatsApp (21) 97294-4307.', 429);

	$nome = sanitize_text_field(isset($p['nome']) ? $p['nome'] : '');
	$tel = preg_replace('/\D+/', '', isset($p['telefone']) ? $p['telefone'] : '');
	$email = sanitize_email(isset($p['email']) ? $p['email'] : '');
	$assuntos = cx_contato_assuntos();
	$assunto = isset($p['assunto'], $assuntos[$p['assunto']]) ? $p['assunto'] : 'outro';
	$prefs = array('whatsapp' => 'WhatsApp', 'telefone' => 'Ligação', 'email' => 'E-mail');
	$pref = isset($p['resposta'], $prefs[$p['resposta']]) ? $p['resposta'] : 'whatsapp';
	$msg = sanitize_textarea_field(isset($p['mensagem']) ? $p['mensagem'] : '');
	$lgpd = !empty($p['consentimento']);
	$origem = sanitize_text_field(isset($p['origem']) ? $p['origem'] : '');

	if (mb_strlen($nome) < 2) return $resp(false, 'Informe o seu nome.', 400);
	if (strlen($tel) < 10 || strlen($tel) > 13) return $resp(false, 'Informe um telefone ou WhatsApp com DDD.', 400);
	if ($email && !is_email($email)) return $resp(false, 'O e-mail parece incorreto.', 400);
	if ($pref === 'email' && !$email) return $resp(false, 'Para receber a resposta por e-mail, informe o seu e-mail.', 400);
	if (mb_strlen($msg) < 5) return $resp(false, 'Escreva a sua mensagem.', 400);
	if (mb_strlen($msg) > 2000) $msg = mb_substr($msg, 0, 2000);
	if (preg_match_all('#https?://#i', $msg) > 2) return $resp(false, 'A mensagem tem links demais.', 400);
	if (!$lgpd) return $resp(false, 'Marque a caixa de concordância com a política de privacidade.', 400);

	set_transient($k, $n + 1, HOUR_IN_SECONDS);

	if (strlen($tel) <= 11) $tel55 = '55' . $tel; else $tel55 = $tel;
	$telfmt = strlen($tel) == 11 ? sprintf('(%s) %s-%s', substr($tel, 0, 2), substr($tel, 2, 5), substr($tel, 7)) : (strlen($tel) == 10 ? sprintf('(%s) %s-%s', substr($tel, 0, 2), substr($tel, 2, 4), substr($tel, 6)) : $tel);
	$quando = wp_date('d/m/Y H:i');

	$corpo = "Nova mensagem pelo site da Consumed\n\n"
		. "Nome: $nome\n"
		. "Telefone/WhatsApp: $telfmt\n"
		. "Abrir no WhatsApp: https://wa.me/$tel55\n"
		. "E-mail: " . ($email ? $email : '(não informado)') . "\n"
		. "Assunto: " . $assuntos[$assunto] . "\n"
		. "Prefere resposta por: " . $prefs[$pref] . "\n"
		. "Enviado em: $quando" . ($origem ? " (página: $origem)" : '') . "\n\n"
		. "Mensagem:\n$msg\n\n"
		. "—\nO paciente concordou com a política de privacidade do site. Esta mensagem também fica guardada no painel do site em \"Mensagens do site\" e é apagada automaticamente após 12 meses.";

	$id = wp_insert_post(array(
		'post_type' => 'cx_mensagem', 'post_status' => 'private',
		'post_title' => $assuntos[$assunto] . ' – ' . $nome . ' – ' . $telfmt,
		'post_content' => $corpo,
	));
	if ($id && !is_wp_error($id)) {
		update_post_meta($id, 'cx_tel', $tel);
		update_post_meta($id, 'cx_email', $email);
		update_post_meta($id, 'cx_pref', $pref);
	}

	$headers = array('Content-Type: text/plain; charset=UTF-8', 'From: Site Consumed <site@consumedolhos.com.br>');
	if ($email) $headers[] = 'Reply-To: ' . $nome . ' <' . $email . '>';
	$enviado = wp_mail(CX_CONTATO_PARA, '[Site] ' . $assuntos[$assunto] . ' – ' . $nome, $corpo, $headers);
	if ($id && !is_wp_error($id)) update_post_meta($id, 'cx_email_enviado', $enviado ? 'sim' : 'nao');

	$primeiro = explode(' ', $nome)[0];
	return $resp(true, 'Mensagem enviada! Obrigado, ' . $primeiro . '. Vamos responder por ' . strtolower($prefs[$pref]) . ' em horário comercial.');
}

// Apaga mensagens com mais de 12 meses (LGPD)
add_action('init', function () {
	if (!wp_next_scheduled('cx_contato_limpeza')) wp_schedule_event(time() + 3600, 'daily', 'cx_contato_limpeza');
});
add_action('cx_contato_limpeza', function () {
	$velhas = get_posts(array('post_type' => 'cx_mensagem', 'post_status' => 'any', 'numberposts' => 200, 'fields' => 'ids',
		'date_query' => array(array('before' => '12 months ago'))));
	foreach ($velhas as $v) wp_delete_post($v, true);
});

add_shortcode('cx_contato_form', function ($atts) {
	$a = shortcode_atts(array('origem' => '', 'titulo' => 'Prefere escrever? Mande uma mensagem'), $atts);
	static $css = false;
	$id = 'cxf' . wp_rand(100, 999);
	$qid = get_queried_object_id();
	$volta = esc_url($qid ? get_permalink($qid) : home_url('/'));
	$aviso = '';
	if (isset($_GET['cxmsg'])) $aviso = $_GET['cxmsg'] === 'ok' ? '<p class="cxf-ok">Mensagem enviada! Vamos responder em horário comercial.</p>' : '<p class="cxf-err">Não foi possível enviar. Confira os campos ou chame no WhatsApp (21) 97294-4307.</p>';
	$o = '';
	if (!$css) {
		$css = true;
		$o .= '<style id="cxf-css">.cxf{max-width:640px;margin:0 auto;background:#fff;border:1px solid #e3e8ef;border-radius:14px;padding:22px;box-shadow:0 4px 18px rgba(16,42,67,.06);text-align:left}'
			. '.cxf h2,.cxf h3{margin:0 0 6px;color:#102a43;font-size:22px;line-height:1.25}.cxf .cxf-sub{margin:0 0 16px;color:#52606d;font-size:15px}'
			. '.cxf label{display:block;font-weight:600;font-size:15px;color:#243b53;margin:12px 0 5px}.cxf .op{font-weight:400;color:#7b8794}'
			. '.cxf input[type=text],.cxf input[type=tel],.cxf input[type=email],.cxf select,.cxf textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border:1px solid #bcccdc;border-radius:10px;background:#fff;color:#102a43}'
			. '.cxf textarea{min-height:110px;resize:vertical}.cxf input:focus,.cxf select:focus,.cxf textarea:focus{outline:2px solid #2680c2;border-color:#2680c2}'
			. '.cxf .cxf-pref{display:flex;flex-wrap:wrap;gap:8px}.cxf .cxf-pref label{display:flex;align-items:center;gap:6px;margin:0;font-weight:500;border:1px solid #bcccdc;border-radius:999px;padding:9px 14px;cursor:pointer}'
			. '.cxf .cxf-pref input{margin:0}.cxf .cxf-pref label:has(input:checked){border-color:#1f9d55;background:#e3f9e5}'
			. '.cxf .cxf-lgpd{display:flex;gap:8px;align-items:flex-start;font-weight:400;font-size:14px;color:#52606d;margin-top:14px}.cxf .cxf-lgpd input{margin-top:3px;width:18px;height:18px;flex:none}'
			. '.cxf .cxf-nota{font-size:13px;color:#7b8794;margin:10px 0 0}.cxf button{margin-top:16px;width:100%;font:inherit;font-size:17px;font-weight:700;color:#fff;background:#0b3d6e;border:0;border-radius:10px;padding:14px;cursor:pointer}'
			. '.cxf button[disabled]{opacity:.6}.cxf .cxf-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}'
			. '.cxf-ok,.cxf-err{padding:12px 14px;border-radius:10px;font-weight:600;margin:12px 0 0}.cxf-ok{background:#e3f9e5;color:#1f6f43}.cxf-err{background:#ffeeee;color:#a61b1b}'
			. '.cxf a{color:#0b5cad}</style>';
	}
	$ops = '';
	foreach (cx_contato_assuntos() as $k => $v) $ops .= '<option value="' . esc_attr($k) . '">' . esc_html($v) . '</option>';
	$o .= '<form class="cxf" id="' . $id . '" method="post" action="' . esc_url(rest_url('consumed/v1/contato')) . '" novalidate>'
		. '<h3>' . esc_html($a['titulo']) . '</h3>'
		. '<p class="cxf-sub">Para convênios, documentos ou dúvidas. Respondemos em horário comercial. Para agendar mais rápido, use o WhatsApp.</p>'
		. '<label for="' . $id . 'n">Seu nome</label><input type="text" id="' . $id . 'n" name="nome" autocomplete="name" required maxlength="80">'
		. '<label for="' . $id . 't">Telefone ou WhatsApp com DDD</label><input type="tel" id="' . $id . 't" name="telefone" autocomplete="tel" inputmode="tel" placeholder="(21) 99999-9999" required maxlength="20">'
		. '<label for="' . $id . 'e">E-mail <span class="op">(opcional)</span></label><input type="email" id="' . $id . 'e" name="email" autocomplete="email" inputmode="email" maxlength="100">'
		. '<label for="' . $id . 'a">Assunto</label><select id="' . $id . 'a" name="assunto">' . $ops . '</select>'
		. '<label for="' . $id . 'm">Mensagem</label><textarea id="' . $id . 'm" name="mensagem" required maxlength="2000"></textarea>'
		. '<p class="cxf-nota">Por segurança, não envie resultados de exames nem documentos por aqui.</p>'
		. '<label>Como prefere receber a resposta?</label><div class="cxf-pref">'
		. '<label><input type="radio" name="resposta" value="whatsapp" checked> WhatsApp</label>'
		. '<label><input type="radio" name="resposta" value="telefone"> Ligação</label>'
		. '<label><input type="radio" name="resposta" value="email"> E-mail</label></div>'
		. '<label class="cxf-lgpd"><input type="checkbox" name="consentimento" value="1" required> <span>Concordo que a Consumed use estes dados só para responder a minha mensagem, conforme a <a href="' . esc_url(home_url('/politica-de-cookies-br/')) . '" target="_blank" rel="noopener">política de privacidade</a>.</span></label>'
		. '<div class="cxf-hp" aria-hidden="true"><label>Não preencha<input type="text" name="site_url_x" tabindex="-1" autocomplete="off"></label></div>'
		. '<input type="hidden" name="t" value=""><input type="hidden" name="origem" value="' . esc_attr($a['origem']) . '"><input type="hidden" name="volta" value="' . $volta . '">'
		. '<button type="submit">Enviar mensagem</button><div class="cxf-res" role="status" aria-live="polite">' . $aviso . '</div>'
		. '</form>'
		. '<script>(function(){var f=document.getElementById("' . $id . '");if(!f)return;f.t.value=Math.floor(Date.now()/1000);'
		. 'f.addEventListener("submit",function(ev){ev.preventDefault();var r=f.querySelector(".cxf-res"),b=f.querySelector("button");'
		. 'var falta=null;if(f.nome.value.trim().length<2)falta=f.nome;else if(f.telefone.value.replace(/\D/g,"").length<10)falta=f.telefone;else if(f.mensagem.value.trim().length<5)falta=f.mensagem;'
		. 'if(falta){r.innerHTML="<p class=\"cxf-err\">Preencha nome, telefone com DDD e a mensagem.</p>";falta.focus();return}'
		. 'if(f.resposta.value==="email"&&!f.email.value.trim()){r.innerHTML="<p class=\"cxf-err\">Para resposta por e-mail, informe o seu e-mail.</p>";f.email.focus();return}'
		. 'if(!f.consentimento.checked){r.innerHTML="<p class=\"cxf-err\">Marque a caixa de concordância para enviar.</p>";return}'
		. 'b.disabled=true;b.textContent="Enviando...";'
		. 'fetch(f.action,{method:"POST",headers:{"X-CX-Form":"1"},body:new FormData(f)}).then(function(x){return x.json()}).then(function(j){'
		. 'r.innerHTML="<p class=\""+(j.ok?"cxf-ok":"cxf-err")+"\">"+(j.msg||"Erro ao enviar.")+"</p>";'
		. 'if(j.ok){f.reset();b.textContent="Mensagem enviada";try{window.dataLayer=window.dataLayer||[];dataLayer.push({event:"formulario_contato"})}catch(e){}}else{b.disabled=false;b.textContent="Enviar mensagem"}'
		. '}).catch(function(){r.innerHTML="<p class=\"cxf-err\">Sem conexão. Tente de novo ou chame no WhatsApp (21) 97294-4307.</p>";b.disabled=false;b.textContent="Enviar mensagem"})});})();</script>';
	return $o;
});
