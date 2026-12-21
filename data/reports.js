/* Sample reports.
   DEFAULT_REPORT is shown for every test that does not have its own report yet.
   To add a real sample for a test:
   1. Put the PDF in the "reports" folder, named by test code, e.g. reports/BI005.pdf
   2. Add a line below:  "TEST-CODE": "reports/FILE-NAME.pdf",
   Always remove patient names, IDs and phone numbers from sample reports. */
window.DEFAULT_REPORT = "reports/sample-report.pdf";
window.SAMPLE_REPORTS = {
  // "BI005": "reports/BI005.pdf",
};
