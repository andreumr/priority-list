## ADDED Requirements

### Requirement: Column dividers
Every day row and the column header row SHALL show a vertical divider between the Day and Due / Events columns and another between the Due / Events and Priority columns, drawn the same way, so the three columns read as aligned vertical lanes from the header down through the timeline.

#### Scenario: Dividers in rows and header
- **WHEN** the timeline is shown
- **THEN** each day row and the column header row show a vertical line between Day and Due / Events and a vertical line between Due / Events and Priority

#### Scenario: Dividers do not change row height
- **WHEN** the dividers are shown at any zoom level
- **THEN** day rows keep their uniform height and the dividers span the full row height
