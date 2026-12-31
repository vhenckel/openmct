/*****************************************************************************
 * Open MCT, Copyright (c) 2014-2026, United States Government
 * as represented by the Administrator of the National Aeronautics and Space
 * Administration. All rights reserved.
 *
 * Open MCT is licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0.
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Open MCT includes source code licensed under additional open source
 * licenses. See the Open Source Licenses file (LICENSES.md) included with
 * this source code distribution or the Licensing information page available
 * at runtime from the About dialog for additional information.
 *****************************************************************************/
import { createOpenMct, resetApplicationState } from 'utils/testing';

import { ORDER } from '../constants.js';
import TelemetryTableColumn from '../TelemetryTableColumn.js';
import TelemetryTableRow from '../TelemetryTableRow.js';
import TableRowCollection from './TableRowCollection.js';

describe('TableRowCollection column filters', () => {
  let openmct;
  let collection;
  let allRows;
  let eventColumns;
  let numericColumns;
  let limitEvaluator;

  beforeEach(() => {
    openmct = createOpenMct();
    collection = new TableRowCollection();
    collection.sortBy({ key: 'utc', direction: ORDER.ASCENDING });

    allRows = [];
    limitEvaluator = { evaluate: () => undefined };

    // TelemetryTable listens for resetRowsFromAllData and repopulates from all telemetry
    collection.on('resetRowsFromAllData', () => {
      collection.clearRowsFromTableAndFilter(allRows);
    });

    const eventDomainObject = {
      name: 'Event Generator',
      telemetry: {
        values: [
          { key: 'utc', name: 'Time', format: 'utc' },
          { key: 'message', name: 'Message', format: 'string' }
        ]
      }
    };
    const numericDomainObject = {
      name: 'Sine Wave Generator',
      telemetry: {
        values: [
          { key: 'utc', name: 'Time', format: 'utc' },
          { key: 'sin', name: 'Sine', format: 'number' }
        ]
      }
    };

    eventColumns = buildColumnMap(openmct, eventDomainObject, ['utc', 'message']);
    numericColumns = buildColumnMap(openmct, numericDomainObject, ['utc', 'sin']);
  });

  afterEach(() => {
    collection.destroy();

    return resetApplicationState(openmct);
  });

  function buildColumnMap(mct, domainObject, keys) {
    const metadata = mct.telemetry.getMetadata(domainObject);

    return keys.reduce((map, key) => {
      map[key] = new TelemetryTableColumn(mct, metadata.value(key));

      return map;
    }, {});
  }

  function makeEventRow(message, utc) {
    return new TelemetryTableRow({ utc, message }, eventColumns, 'event-object', limitEvaluator);
  }

  function makeNumericRow(sin, utc) {
    return new TelemetryTableRow({ utc, sin }, numericColumns, 'numeric-object', limitEvaluator);
  }

  function addRows(rows) {
    allRows = allRows.concat(rows);
    collection.addRows(rows);
  }

  function getRowMessages() {
    return collection.getRows().map((row) => row.datum.message);
  }

  it('filters rows by case-insensitive substring match', () => {
    addRows([makeEventRow('Roger', 1), makeEventRow('Wilco', 2)]);

    collection.setColumnFilter('message', 'ROGER');

    expect(getRowMessages()).toEqual(['Roger']);
  });

  it('excludes rows that do not have the filtered column', () => {
    const rogerRow = makeEventRow('Roger', 1);
    const numericRow = makeNumericRow(0.5, 2);
    addRows([rogerRow, numericRow]);

    collection.setColumnFilter('message', 'Roger');
    expect(collection.getRows()).toEqual([rogerRow]);

    collection.setColumnFilter('message', '');
    collection.setColumnFilter('sin', '0.5');
    expect(collection.getRows()).toEqual([numericRow]);
  });

  it('applies filters to incoming rows added after the filter was set', () => {
    collection.setColumnFilter('message', 'Roger');

    addRows([makeEventRow('Roger', 1), makeNumericRow(0.5, 2), makeEventRow('Wilco', 3)]);

    expect(getRowMessages()).toEqual(['Roger']);
  });

  it('excludes rows missing one of multiple column filters regardless of filter key order', () => {
    collection.setColumnFilter('message', 'Roger');
    collection.setColumnFilter('sin', '0.5');

    addRows([makeEventRow('Roger', 1), makeNumericRow(0.5, 2)]);

    expect(collection.getRows()).toEqual([]);

    collection.setColumnFilter('message', '');
    collection.setColumnFilter('sin', '');
    collection.setColumnFilter('sin', '0.5');
    collection.setColumnFilter('message', 'Roger');

    expect(collection.getRows()).toEqual([]);
  });

  it('excludes rows whose formatted value for the filtered column is undefined', () => {
    addRows([makeEventRow('Roger', 1), makeEventRow(undefined, 2), makeEventRow('Wilco', 3)]);

    collection.setColumnFilter('message', 'Roger');
    expect(getRowMessages()).toEqual(['Roger']);

    addRows([makeEventRow(undefined, 4)]);
    expect(getRowMessages()).toEqual(['Roger']);
  });

  it('excludes rows missing the filtered column when using regex filters', () => {
    addRows([makeEventRow('Roger that', 1), makeNumericRow(0.5, 2)]);

    collection.setColumnRegexFilter('message', '^Roger');

    expect(getRowMessages()).toEqual(['Roger that']);
  });

  it('excludes rows whose formatted value for a regex filter is undefined', () => {
    addRows([makeEventRow('Roger that', 1), makeEventRow(undefined, 2)]);

    collection.setColumnRegexFilter('message', '^Roger');

    expect(getRowMessages()).toEqual(['Roger that']);
  });

  it('restores matching rows when filters are removed', () => {
    const rogerRow = makeEventRow('Roger', 1);
    const numericRow = makeNumericRow(0.5, 2);
    addRows([rogerRow, numericRow]);

    collection.setColumnFilter('message', 'Roger');
    expect(collection.getRows()).toEqual([rogerRow]);

    collection.setColumnFilter('message', '');
    expect(collection.getRows()).toEqual([rogerRow, numericRow]);
  });
});
