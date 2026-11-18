<?php
// Creates or replaces a "File" resource (mod_resource) in a course from a zip:
// the zip is unpacked into the resource's file area (mod_resource/content/0)
// and index.html becomes the main file, display mode "Open".
//
// Usage (inside the web container, as www-data):
//   php upload.php <course shortname> <zip path> <resource name>
//
// stdout: two lines, "view=<url>" and "pluginfile=<url>"; diagnostics on stderr.

define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->libdir . '/filelib.php');
require_once($CFG->libdir . '/resourcelib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/course/modlib.php');
require_once($CFG->dirroot . '/mod/resource/lib.php');

[, $shortname, $zippath, $name] = $argv + [null, null, null, null];
if (!$shortname || !$zippath || !$name) {
    cli_error('usage: upload.php <course shortname> <zip path> <resource name>');
}
if (!is_readable($zippath)) {
    cli_error("cannot read zip: {$zippath}");
}

\core\session\manager::set_user(get_admin());
$course = $DB->get_record('course', ['shortname' => $shortname], '*', MUST_EXIST);

// Which display modes the site offers (admin setting resource/displayoptions).
$alloptions = resourcelib_get_displayoptions([
    RESOURCELIB_DISPLAY_AUTO, RESOURCELIB_DISPLAY_EMBED, RESOURCELIB_DISPLAY_FRAME,
    RESOURCELIB_DISPLAY_NEW, RESOURCELIB_DISPLAY_DOWNLOAD, RESOURCELIB_DISPLAY_OPEN,
    RESOURCELIB_DISPLAY_POPUP,
]);
$enabled = explode(',', (string) get_config('resource', 'displayoptions'));
foreach ($alloptions as $value => $label) {
    $state = in_array((string) $value, $enabled, true) ? 'enabled' : 'disabled';
    fwrite(STDERR, "display option {$value} \"{$label}\": {$state} on this site\n");
}
$display = RESOURCELIB_DISPLAY_OPEN;

// Find an existing resource of that name, otherwise create an empty one.
$existing = $DB->get_records('resource', ['course' => $course->id, 'name' => $name], 'id');
if (count($existing) > 1) {
    cli_error("more than one resource named \"{$name}\" in course {$shortname}");
}
if ($existing) {
    $resource = reset($existing);
    $cm = get_coursemodule_from_instance('resource', $resource->id, $course->id, false, MUST_EXIST);
    fwrite(STDERR, "replacing files of existing resource \"{$name}\" (cmid {$cm->id})\n");
} else {
    $moduleinfo = (object) [
        'modulename' => 'resource',
        'module' => $DB->get_field('modules', 'id', ['name' => 'resource'], MUST_EXIST),
        'name' => $name,
        'course' => $course->id,
        'section' => 0,
        'visible' => 1,
        'visibleoncoursepage' => 1,
        'cmidnumber' => '',
        'intro' => '',
        'introformat' => FORMAT_HTML,
        'files' => file_get_unused_draft_itemid(), // Empty draft area; filled below.
        'display' => $display,
        'printintro' => 0,
        'showsize' => 0,
        'showtype' => 0,
        'showdate' => 0,
        'filterfiles' => 0,
        'revision' => 1, // Same start value as the Moodle form.
    ];
    $moduleinfo = add_moduleinfo($moduleinfo, $course);
    $cm = get_coursemodule_from_id('resource', $moduleinfo->coursemodule, $course->id, false, MUST_EXIST);
    $resource = $DB->get_record('resource', ['id' => $cm->instance], '*', MUST_EXIST);
    fwrite(STDERR, "created resource \"{$name}\" (cmid {$cm->id})\n");
}

// Replace the content file area with the unpacked zip.
$context = context_module::instance($cm->id);
$fs = get_file_storage();
$fs->delete_area_files($context->id, 'mod_resource', 'content');

$result = get_file_packer('application/zip')
    ->extract_to_storage($zippath, $context->id, 'mod_resource', 'content', 0, '/');
if (!$result) {
    cli_error('could not unpack zip');
}
foreach ($result as $path => $status) {
    if ($status !== true) {
        cli_error("could not unpack {$path}: {$status}");
    }
}

$main = $fs->get_file($context->id, 'mod_resource', 'content', 0, '/', 'index.html');
if (!$main) {
    cli_error('zip has no index.html at its top level');
}
// The file with the lowest non-zero sortorder is the main file.
file_set_sortorder($context->id, 'mod_resource', 'content', 0, '/', 'index.html', 1);

// Same bookkeeping as resource_update_instance(): the revision is part of the
// pluginfile URL, so bumping it gives changed files a fresh URL.
$resource->display = $display;
$resource->displayoptions = serialize([]);
$resource->filterfiles = 0;
$resource->revision = $existing ? $resource->revision + 1 : $resource->revision;
$resource->timemodified = time();
$DB->update_record('resource', $resource);
rebuild_course_cache($course->id, true);

$files = $fs->get_area_files($context->id, 'mod_resource', 'content', 0, 'filepath, filename', false);
fwrite(STDERR, sprintf("unpacked %d files, main file /index.html, display mode %d (\"%s\"), revision %d\n",
    count($files), $display, $alloptions[$display], $resource->revision));

$viewurl = new moodle_url('/mod/resource/view.php', ['id' => $cm->id]);
$fileurl = moodle_url::make_pluginfile_url($context->id, 'mod_resource', 'content',
    $resource->revision, '/', 'index.html');
echo 'view=' . $viewurl->out(false) . "\n";
echo 'pluginfile=' . $fileurl->out(false) . "\n";
