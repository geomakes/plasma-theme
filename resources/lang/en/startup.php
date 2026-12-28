<?php

declare(strict_types=1);

return [
    'title' => 'Startup parameters',
    'subtitle' => 'Configure the run command, the Java version and the egg variables.',
    'loading' => 'Loading startup settings...',
    'error_title' => 'The startup settings could not be loaded',
    'retry' => 'Try again',
    'command_title' => 'Startup command',
    'command_unavailable' => 'No startup command is available for this server.',
    'command_copy' => 'Copy startup command',
    'copied' => 'Copied to clipboard.',
    'copy_failed' => 'Could not copy. Select the value and copy it by hand.',
    'command_help_prefix' => 'Dynamic variables such as',
    'command_help_and' => 'and',
    'command_help_suffix' => 'are resolved automatically when the server starts.',
    'command_readonly_note' => 'The startup command is defined by the egg and cannot be edited here.',
    'image_title' => 'Docker image',
    'image_environment' => 'Runtime environment',
    'image_custom' => 'This server\'s Docker image was set by an administrator and cannot be changed here.',
    'image_no_permission' => 'You do not have permission to change the Docker image.',
    'image_restart_note' => 'The container will restart with the new Docker image the next time the server starts.',
    'image_switching' => 'Switching the Docker image...',
    'variables_title' => 'Environment variables',
    'variables_read_only' => 'Your account can view these values but cannot change them.',
    'variables_empty_title' => 'No variables',
    'variables_empty_description' => 'This server doesn\'t have any startup variables to configure.',
    'variable_read_only' => 'Read only',
    'variable_saving' => 'Saving...',
    'variable_saved' => 'Saved',
    'variable_save_failed' => 'The value could not be saved.',
];
