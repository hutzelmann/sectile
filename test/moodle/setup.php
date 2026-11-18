<?php
// Creates the test course and the enrolled student user. Idempotent.
// Usage (inside the web container): php setup.php <course shortname> <student username> <password>

define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/user/lib.php');
require_once($CFG->libdir . '/enrollib.php');

[, $shortname, $username, $password] = $argv + [null, null, null, null];
if (!$shortname || !$username || !$password) {
    cli_error('usage: setup.php <course shortname> <student username> <password>');
}

\core\session\manager::set_user(get_admin());

$course = $DB->get_record('course', ['shortname' => $shortname]);
if (!$course) {
    $course = create_course((object) [
        'fullname' => 'Sectile viewer test course',
        'shortname' => $shortname,
        'category' => core_course_category::get_default()->id,
        'format' => 'topics',
        'numsections' => 1,
        'visible' => 1,
    ]);
    cli_writeln("created course {$shortname} (id {$course->id})");
}

$user = $DB->get_record('user', ['username' => $username, 'mnethostid' => $CFG->mnet_localhost_id]);
if (!$user) {
    $userid = user_create_user((object) [
        'username' => $username,
        'password' => $password,
        'firstname' => 'Sectile',
        'lastname' => 'Student',
        'email' => $username . '@example.invalid',
        'auth' => 'manual',
        'confirmed' => 1,
        'mnethostid' => $CFG->mnet_localhost_id,
    ]);
    $user = $DB->get_record('user', ['id' => $userid], '*', MUST_EXIST);
    cli_writeln("created user {$username} (id {$user->id})");
}

$context = context_course::instance($course->id);
if (!is_enrolled($context, $user)) {
    $manual = enrol_get_plugin('manual');
    $instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
    if (!$instance) {
        $manual->add_instance($course);
        $instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual'], '*', MUST_EXIST);
    }
    $studentrole = $DB->get_record('role', ['shortname' => 'student'], '*', MUST_EXIST);
    $manual->enrol_user($instance, $user->id, $studentrole->id);
    cli_writeln("enrolled {$username} in {$shortname} as student");
}

cli_writeln("course {$shortname}: {$CFG->wwwroot}/course/view.php?id={$course->id}");
