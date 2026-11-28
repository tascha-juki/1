import {initNavigation,openPage} from "./navigation.js";
import {initStudents} from "./students/students.js";
import {initInterface} from "./interface.js";

initNavigation();
initStudents(openPage);
initInterface();
