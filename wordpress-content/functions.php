<?php 

add_action('rest_api_init', function () {
	register_rest_route('headless/v1', '/navigation', [
		'methods'             => 'GET',
		'permission_callback' => '__return_true',
		'callback'            => function () {
			if (!function_exists('get_field')) {
				return ['navigation' => []];
			}
			// Options page slug "navigation" – try page slug first, then 'option'
			$nav = get_field('navigation', 'navigation');
			if (!is_array($nav)) {
				$nav = get_field('navigation', 'option');
			}
			if (!is_array($nav)) {
				$nav = [];
			}
			return ['navigation' => array_values($nav)];
		},
	]);
});

?>