# Skiilskuul Learning Hub — Manual QA Guide

Fill in **Actual Result** and **Pass/Fail** during live QA execution. Do not mark tests passed prior to execution.

## Student Portal QA

| Test ID | Role | Preconditions | Steps | Expected Result | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- | --- |
| STU-LH-01 | Student | Approved student logged in; published Class 10 & Class 6 resources exist | Open Learning Hub → Study Materials | Class 10 & open resources appear; Class 6 resource is NOT visible | _Pending_ | _Pending_ |
| STU-LH-02 | Student | Published YouTube or MP4 video exists | Open Videos tab → Watch Video | Embedded player or `<video>` renders; Mark Complete updates progress | _Pending_ | _Pending_ |
| STU-LH-03 | Student | Published Notes / Worksheet exists | Open Notes tab → search & filter by subject | Filtered results update; Download works for permitted file | _Pending_ | _Pending_ |
| STU-LH-04 | Student | Published Practice Quiz exists | Open Practice tab → Start Practice → answer → Submit | Score, pass/fail, and explanations appear; formal Grades tab unaffected | _Pending_ | _Pending_ |
| STU-LH-05 | Student | Teacher published formal quiz with MULTIPLE_SELECT | Open Class Quizzes → Attempt → select checkboxes → Submit | Server starts timer, accepts submission, hides answer keys until released | _Pending_ | _Pending_ |
| STU-LH-06 | Student | Published Career exists | Open Careers tab → Explore Career → Save | Full career details appear; persists under Saved | _Pending_ | _Pending_ |
| STU-LH-07 | Student | Published Skill Pathway with resource + practice quiz steps | Open Skill Pathways → Start → try completing quiz step before passing → pass quiz → complete | Premature completion blocked with clear error; completes after passing and persists on reload | _Pending_ | _Pending_ |
| STU-LH-08 | Student | Unpublished/other-school file ID known | Attempt `GET /api/v1/files/<id>/download` | HTTP 403 Forbidden | _Pending_ | _Pending_ |

## Teacher Portal QA

| Test ID | Role | Preconditions | Steps | Expected Result | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- | --- |
| TCH-LH-01 | Teacher | Approved teacher with assigned class/subject | Open Learning Content → Upload New Content (PDF, Draft) | Draft saved; NOT visible to students yet | _Pending_ | _Pending_ |
| TCH-LH-02 | Teacher | Draft material exists | Click Publish on draft | Status updates to PUBLISHED; eligible students notified & see it | _Pending_ | _Pending_ |
| TCH-LH-03 | Teacher | Published material exists | Edit → change topic/title; then Archive | Updates persist; archived item hidden from students | _Pending_ | _Pending_ |
| TCH-LH-04 | Teacher | Published classroom material exists | Click Submit to Hub | Appears in Super Admin Pending Review queue with status `PENDING_REVIEW` | _Pending_ | _Pending_ |
| TCH-LH-05 | Teacher | Assigned class/subject exists | Create Assignment (with reference PDF) → Publish | Appears in student Assignments tab; reference PDF downloadable | _Pending_ | _Pending_ |
| TCH-LH-06 | Teacher | Student submitted assignment | Open Submissions → Evaluate (marks, feedback, release) | Evaluation recorded in review history; student sees released grade & feedback | _Pending_ | _Pending_ |
| TCH-LH-07 | Teacher | Formal quiz created with subjective question | Open Quiz Manager → Manage → Review attempt → enter marks → Release | Manual score + auto score summed; student receives result notification | _Pending_ | _Pending_ |

## School Admin Portal QA

| Test ID | Role | Preconditions | Steps | Expected Result | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- | --- |
| SA-LH-01 | School Admin | Teacher activities exist in own school + another school | Open Learning Activities | Only own school activities appear; KPI summary matches rows | _Pending_ | _Pending_ |
| SA-LH-02 | School Admin | Multiple teachers/subjects/types exist | Filter by Teacher, Activity Type, Status, Class, Section, Subject | Table updates accurately with matching rows | _Pending_ | _Pending_ |
| SA-LH-03 | School Admin | Assignment with LATE submission & Quiz with attempts exist | Check participation counts & open Details modal | LATE submissions and quiz attempts counted; read-only notice displayed; no edit controls | _Pending_ | _Pending_ |
| SA-LH-04 | School Admin | Active assignment exists | Click Contact Teacher → submit message | Notification delivered to responsible teacher | _Pending_ | _Pending_ |

## Super Admin Portal QA

| Test ID | Role | Preconditions | Steps | Expected Result | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- | --- |
| SUP-LH-01 | Super Admin | Logged in as Super Admin | Open Learning Hub → Resources → Add Resource (PDF) → Publish | Resource created & visible to eligible students | _Pending_ | _Pending_ |
| SUP-LH-02 | Super Admin | Logged in as Super Admin | Create Course → add Module → add Lesson → Publish | Persists in DB with nested module & lesson | _Pending_ | _Pending_ |
| SUP-LH-03 | Super Admin | Logged in as Super Admin | Create Practice Quiz → add questions with explanations → Publish | Visible to eligible students under Practice tab | _Pending_ | _Pending_ |
| SUP-LH-04 | Super Admin | Logged in as Super Admin | Create Skill Pathway → add ordered Resource & Practice Quiz steps → Publish | Visible to eligible students under Skill Pathways tab | _Pending_ | _Pending_ |
| SUP-LH-05 | Super Admin | Logged in as Super Admin | Create Career record → Publish | Visible to students under Careers tab | _Pending_ | _Pending_ |
| SUP-LH-06 | Super Admin | Teacher submitted resource in review queue | Open Pending Review → attempt Reject without remarks → enter remarks → Reject | Blank reason blocked; rejection recorded with reviewer & timestamp | _Pending_ | _Pending_ |
| SUP-LH-07 | Super Admin | Logged in as Super Admin | Pending Review → Approve teacher submission | Resource transitions to PUBLISHED and author is notified | _Pending_ | _Pending_ |
| SUP-LH-08 | Super Admin | Logged in as Super Admin | Subjects & Categories → add category & subject | Saved and listed immediately | _Pending_ | _Pending_ |
