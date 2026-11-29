import {initNavigation,openPage} from "./navigation.js";
import {initStudents} from "./students/students.js";
import {initSchedule,notifyVacationConflicts} from "./schedule/schedule.js";
import {initSettings} from "./settings/settings.js";
import {initAccount} from "./account.js";
import {loadAppData} from "./data.js";

loadAppData();
initNavigation();
initStudents(openPage);
initSchedule();
initSettings();
initAccount();

notifyVacationConflicts();
