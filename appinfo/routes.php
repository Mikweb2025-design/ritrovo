<?php

declare(strict_types=1);

$r = '/api/r/{token}';
return ['routes' => [
	['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
	['name' => 'page#room', 'url' => '/r/{token}', 'verb' => 'GET'],

	['name' => 'home#home', 'url' => '/api/home', 'verb' => 'GET'],
	['name' => 'home#create', 'url' => '/api/rooms', 'verb' => 'POST'],
	['name' => 'home#people', 'url' => '/api/people', 'verb' => 'GET'],
	['name' => 'home#slots', 'url' => '/api/slots', 'verb' => 'POST'],
	['name' => 'home#files', 'url' => '/api/files', 'verb' => 'GET'],
	['name' => 'home#task', 'url' => '/api/tasks/{id}', 'verb' => 'POST'],
	['name' => 'settings#save', 'url' => '/api/admin', 'verb' => 'POST'],

	['name' => 'room#info', 'url' => $r . '/info', 'verb' => 'GET'],
	['name' => 'room#join', 'url' => $r . '/join', 'verb' => 'POST'],
	['name' => 'room#leave', 'url' => $r . '/leave', 'verb' => 'POST'],
	['name' => 'room#state', 'url' => $r . '/state', 'verb' => 'GET'],
	['name' => 'room#sync', 'url' => $r . '/sync', 'verb' => 'POST'],
	['name' => 'room#signal', 'url' => $r . '/signal', 'verb' => 'POST'],
	['name' => 'room#message', 'url' => $r . '/messages', 'verb' => 'POST'],
	['name' => 'room#editMessage', 'url' => $r . '/messages/{id}', 'verb' => 'PUT'],
	['name' => 'room#deleteMessage', 'url' => $r . '/messages/{id}', 'verb' => 'DELETE'],
	['name' => 'room#react', 'url' => $r . '/messages/{id}/react', 'verb' => 'POST'],
	['name' => 'room#shareFile', 'url' => $r . '/files', 'verb' => 'POST'],
	['name' => 'room#upload', 'url' => $r . '/upload', 'verb' => 'POST'],
	['name' => 'room#download', 'url' => $r . '/files/{id}', 'verb' => 'GET'],
	['name' => 'room#preview', 'url' => $r . '/files/{id}/preview', 'verb' => 'GET'],
	['name' => 'room#update', 'url' => $r, 'verb' => 'PUT'],
	['name' => 'room#destroy', 'url' => $r, 'verb' => 'DELETE'],
	['name' => 'room#addMembers', 'url' => $r . '/members', 'verb' => 'POST'],
	['name' => 'room#removeMember', 'url' => $r . '/members/{uid}', 'verb' => 'DELETE'],
	['name' => 'room#admit', 'url' => $r . '/admit', 'verb' => 'POST'],

	['name' => 'meeting#addPoint', 'url' => $r . '/points', 'verb' => 'POST'],
	['name' => 'meeting#updatePoint', 'url' => $r . '/points/{id}', 'verb' => 'PUT'],
	['name' => 'meeting#deletePoint', 'url' => $r . '/points/{id}', 'verb' => 'DELETE'],
	['name' => 'meeting#stance', 'url' => $r . '/points/{id}/stance', 'verb' => 'POST'],
	['name' => 'meeting#go', 'url' => $r . '/points/{id}/go', 'verb' => 'POST'],
	['name' => 'meeting#moment', 'url' => $r . '/moments', 'verb' => 'POST'],
	['name' => 'meeting#deleteMoment', 'url' => $r . '/moments/{id}', 'verb' => 'DELETE'],
	['name' => 'meeting#round', 'url' => $r . '/rounds', 'verb' => 'POST'],
	['name' => 'meeting#reply', 'url' => $r . '/rounds/{id}/answer', 'verb' => 'POST'],
	['name' => 'meeting#reveal', 'url' => $r . '/rounds/{id}/reveal', 'verb' => 'POST'],
	['name' => 'meeting#endCall', 'url' => $r . '/call/end', 'verb' => 'POST'],
	['name' => 'meeting#minutes', 'url' => $r . '/minutes', 'verb' => 'GET'],
	['name' => 'meeting#sendMinutes', 'url' => $r . '/minutes', 'verb' => 'POST'],
	['name' => 'meeting#cancel', 'url' => $r . '/cancel', 'verb' => 'POST'],

	['name' => 'group#open', 'url' => $r . '/groups', 'verb' => 'POST'],
	['name' => 'group#close', 'url' => $r . '/groups', 'verb' => 'DELETE'],
	['name' => 'group#move', 'url' => $r . '/groups/move', 'verb' => 'POST'],
	['name' => 'group#result', 'url' => $r . '/groups/result', 'verb' => 'POST'],
	['name' => 'group#help', 'url' => $r . '/groups/help', 'verb' => 'POST'],

	['name' => 'speech#turn', 'url' => $r . '/transcript', 'verb' => 'POST'],
	['name' => 'speech#hear', 'url' => $r . '/speech', 'verb' => 'POST'],
	['name' => 'speech#correct', 'url' => $r . '/lines/{id}', 'verb' => 'PUT'],
	['name' => 'speech#replay', 'url' => $r . '/calls/{id}/replay', 'verb' => 'GET'],
	['name' => 'speech#summary', 'url' => $r . '/calls/{id}/summary', 'verb' => 'POST'],

	['name' => 'media#config', 'url' => $r . '/media', 'verb' => 'POST'],
	['name' => 'media#entered', 'url' => $r . '/media/entered', 'verb' => 'POST'],
	// The signaling server adds Talk's own path to the address it is given.
	['name' => 'media#backend', 'url' => '/api/signaling/backend/ocs/v2.php/apps/spreed/api/v1/signaling/backend', 'verb' => 'POST'],
	['name' => 'media#capabilities', 'url' => '/api/signaling/backend/ocs/v2.php/cloud/capabilities', 'verb' => 'GET'],
]];
