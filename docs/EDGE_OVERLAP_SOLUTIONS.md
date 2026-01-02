# Edge Label and Toolbar Overlap Solutions

## Problem Statement

Edge labels and toolbars can overlap with:

- Node bodies and connection handles
- Node toolbars (quick action menus)
- Other edge labels
- Other UI elements

This creates visual clutter and makes interactive elements hard to access.

## Solutions Implemented

### 1. Z-Index Management

**Implementation:**

- Edge label container: `z-index: 1001` (above node toolbars at 1000)
- Edge toolbar: `z-index: 1002` (above label container)
- Ensures proper layering when elements overlap

**Files Modified:**

- `src/edges/styles/edge.module.css`

### 2. Collision Detection

**Implementation:**

- Calculates distance from edge label midpoint to all nodes
- Applies offset when label is within `MIN_NODE_DISTANCE` (60px) of a node
- Offset direction is away from node center
- Skips source and target nodes (expected to be close)

**Algorithm:**

```typescript
1. Convert label position to screen coordinates
2. For each node (excluding source/target):
   - Calculate distance to node bounds
   - If too close, calculate offset vector away from node
3. Apply cumulative offset to label position
```

**Files Modified:**

- `src/edges/SmartEdge.tsx`

**Configuration:**

- `MIN_NODE_DISTANCE = 60` pixels
- `LABEL_OFFSET = 30` pixels (scaled by zoom)

### 3. Intelligent Toolbar Positioning

**Implementation:**

- Determines if label is in upper or lower half of edge path
- Positions toolbar above label when label is in lower portion
- Positions toolbar below label when label is in upper portion
- Uses CSS flexbox `flex-direction: column-reverse` for above positioning

**Files Modified:**

- `src/edges/SmartEdge.tsx`
- `src/edges/styles/edge.module.css`

## Test Cases

### Unit Tests (`src/edges/__tests__/SmartEdge.test.tsx`)

1. **Edge Label Positioning**
   - Renders label at calculated position
   - Displays placeholder when label is empty
   - Applies collision offset when near nodes

2. **Edge Toolbar**
   - Shows on hover
   - Shows when selected
   - Hides during label editing
   - Positions above/below based on label position

3. **Label Editing**
   - Enters edit mode on double-click
   - Submits on Enter
   - Cancels on Escape
   - Submits on blur

4. **Edge Deletion**
   - Calls onDelete handler
   - Stops event propagation

5. **Z-Index Management**
   - Label container has z-index > 1000
   - Toolbar has z-index > label container

6. **Path Type Support**
   - Supports bezier, straight, smoothstep paths

### Integration Tests (`src/edges/__tests__/edgeOverlap.test.tsx`)

1. **Edge Label Near Node**
   - Offsets label when close to node
   - No offset when far from nodes

2. **Edge Label and Node Toolbar Overlap**
   - Edge label z-index above node toolbar
   - Edge toolbar z-index above edge label

3. **Multiple Edge Labels**
   - Handles multiple edges with labels near same node
   - All labels remain visible

4. **Edge Toolbar Positioning**
   - Positions above when label in lower portion
   - Positions below when label in upper portion

5. **Edge Label Near Connection Handles**
   - Offsets to avoid handle areas

## Future Enhancements

### 1. Advanced Collision Detection

- Account for node toolbars in collision calculation
- Consider node expanded state (collapsed nodes take less space)
- Detect overlaps with other edge labels

### 2. Dynamic Label Positioning

- Try multiple positions along edge path
- Choose position with least overlap
- Animate label movement when repositioning

### 3. Layout Algorithm Integration

- Pass edge label positions to ELK layout
- Use ELK's edge routing to minimize overlaps
- Consider label positions in node spacing calculations

### 4. Visual Feedback

- Highlight when label is offset due to collision
- Show collision boundaries in debug mode
- Provide manual label positioning option

## Configuration Options

Consider making these configurable:

- `MIN_NODE_DISTANCE`: Minimum distance before offset (default: 60px)
- `LABEL_OFFSET`: Offset amount (default: 30px)
- `TOOLBAR_POSITION_THRESHOLD`: Threshold for above/below positioning (default: 0.5)

## Performance Considerations

- Collision detection runs on every render
- Consider memoization or throttling for large graphs
- Current implementation is O(n) where n = number of nodes
- Could be optimized with spatial indexing for very large graphs
