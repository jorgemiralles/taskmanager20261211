Feature: Task calendar
  As a user of the task management application
  I want to see my tasks on a monthly calendar
  So that I can see at a glance what is planned on each day and how far along it is

  The calendar shows one month at a time. Each task appears on the day of its date,
  colour coded by status, and the user can move to the previous or next month.

  Background:
    Given today is "2026-12-18"
    And I am on the task list page

  # --- Open ---

  Scenario: Open the calendar on the current month
    When I click "Calendar"
    Then I should see the month "December 2026"
    And day 18 should be marked as today

  Scenario: Open a month by its address
    When I go to the calendar for "2027-02"
    Then I should see the month "February 2027"

  Scenario: An invalid month address shows the current month
    When I go to the calendar for "2027-13"
    Then I should see the month "December 2026"

  # --- Tasks on the calendar ---

  Scenario: Show tasks on their dates
    Given the following tasks exist:
      | title              | date       | description       | status      |
      | Write project plan | 2026-12-15 | Draft the Q1 plan | Pending     |
      | Review budget      | 2026-12-18 | Check Q1 budget   | In Progress |
      | Send report        | 2026-12-18 | Monthly report    | Done        |
    When I click "Calendar"
    Then day 15 should show the task "Write project plan"
    And day 18 should show the tasks "Review budget" and "Send report"

  Scenario Outline: Colour code tasks by status
    Given a task titled "<title>" with status "<status>" exists on "2026-12-10"
    When I click "Calendar"
    Then the task "<title>" should be shown with the status "<status>"

    Examples:
      | title              | status      |
      | Write project plan | Pending     |
      | Review budget      | In Progress |
      | Send report        | Done        |

  Scenario: Show a legend of the status colours
    When I click "Calendar"
    Then I should see a legend with "Pending", "In Progress" and "Done"

  Scenario: Tasks from other months are not shown
    Given a task titled "January kickoff" with status "Pending" exists on "2027-01-05"
    When I click "Calendar"
    Then the calendar should not show the task "January kickoff"
    And I should see the message "No tasks this month"

  Scenario: Open a task from the calendar
    Given a task titled "Send report" with status "Done" exists on "2026-12-10"
    When I click "Calendar"
    And I open the task "Send report"
    Then I should see the title "Send report"
    And I should see the status "Done"

  # --- Navigate ---

  Scenario: Go to the next month
    Given a task titled "January kickoff" with status "Pending" exists on "2027-01-05"
    When I click "Calendar"
    And I click "Next month"
    Then I should see the month "January 2027"
    And day 5 should show the task "January kickoff"

  Scenario: Go to the previous month
    When I click "Calendar"
    And I click "Previous month"
    Then I should see the month "November 2026"

  Scenario: Go across a year boundary
    When I go to the calendar for "2027-01"
    And I click "Previous month"
    Then I should see the month "December 2026"

  Scenario: Return to the current month
    When I go to the calendar for "2027-05"
    And I click "Today"
    Then I should see the month "December 2026"

  # --- Switch views ---

  Scenario: Switch back to the task list
    When I click "Calendar"
    And I click "List"
    Then I should see the message "No tasks yet"
