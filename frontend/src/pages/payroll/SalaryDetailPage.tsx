import { useParams, useNavigate } from 'react-router-dom';
import { salaryData } from '../../data/salaryDummyData';

export default function SalaryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const employee = salaryData.find(
    (emp) => emp.id.toString() === id
  );

  if (!employee) {
    return (
      <div className="p-8 text-white">
        Employee not found
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">

      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-white">
          Salary Details
        </h1>

        <button
          onClick={() => navigate('/salary')}
          className="bg-blue-600 px-4 py-2 rounded-lg text-white"
        >
          Back
        </button>
      </div>

      <div className="bg-[#0f172a] border border-slate-700 rounded-xl p-6">

        <h2 className="text-xl font-semibold text-white mb-4">
          Employee Information
        </h2>

        <div className="grid md:grid-cols-2 gap-4">

          <div>
            <p className="text-gray-400">Employee Name</p>
            <p className="text-white">{employee.name}</p>
          </div>

          <div>
            <p className="text-gray-400">Department</p>
            <p className="text-white">{employee.department}</p>
          </div>

          <div>
            <p className="text-gray-400">Designation</p>
            <p className="text-white">{employee.designation}</p>
          </div>

          <div>
            <p className="text-gray-400">Status</p>
            <p className="text-white">{employee.status}</p>
          </div>

        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-5">

        <div className="bg-green-600 p-5 rounded-xl text-white">
          <h3>Gross Salary</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {employee.grossSalary.toLocaleString()}
          </p>
        </div>

        <div className="bg-red-600 p-5 rounded-xl text-white">
          <h3>Total Deduction</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {employee.deduction.toLocaleString()}
          </p>
        </div>

        <div className="bg-blue-600 p-5 rounded-xl text-white">
          <h3>Net Salary</h3>
          <p className="text-3xl font-bold mt-2">
            ₹ {employee.netSalary.toLocaleString()}
          </p>
        </div>

      </div>

      <div className="bg-[#0f172a] border border-slate-700 rounded-xl overflow-hidden">

        <div className="p-4 border-b border-slate-700">
          <h2 className="text-xl font-semibold text-white">
            Salary Breakdown
          </h2>
        </div>

        <table className="w-full">
          <tbody>

            <tr className="border-b border-slate-700">
              <td className="p-4">Basic Salary</td>
              <td className="p-4">
                ₹ {(employee.grossSalary * 0.5).toFixed(0)}
              </td>
            </tr>

            <tr className="border-b border-slate-700">
              <td className="p-4">HRA</td>
              <td className="p-4">
                ₹ {(employee.grossSalary * 0.2).toFixed(0)}
              </td>
            </tr>

            <tr className="border-b border-slate-700">
              <td className="p-4">Special Allowance</td>
              <td className="p-4">
                ₹ {(employee.grossSalary * 0.15).toFixed(0)}
              </td>
            </tr>

            <tr className="border-b border-slate-700">
              <td className="p-4">PF Deduction</td>
              <td className="p-4 text-red-400">
                ₹ 1800
              </td>
            </tr>

            <tr>
              <td className="p-4">Professional Tax</td>
              <td className="p-4 text-red-400">
                ₹ 200
              </td>
            </tr>

          </tbody>
        </table>

      </div>

    </div>
  );
}